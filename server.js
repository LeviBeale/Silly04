const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { WebSocketServer, WebSocket } = require("ws");

const root = __dirname;
const port = Number(process.env.PORT || 8080);
const rooms = new Map();
const connections = new Map();
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/game.js", ["game.js", "text/javascript; charset=utf-8"]]
]);
const classes = ["builder", "fighter", "miner", "mage", "engineer"];
const baseClasses = ["builder", "fighter", "miner"];
const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function send(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function safeName(value) {
  if (typeof value !== "string") return "Wanderer";
  const name = value.replace(/[<>]/g, "").trim().slice(0, 20);
  return name || "Wanderer";
}

function randomInt(min, max) {
  return crypto.randomInt(min, max + 1);
}

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 3 }, () => codeAlphabet[crypto.randomInt(codeAlphabet.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function snapAngle(angle) {
  return Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
}

function structureTopHeight(type) {
  if (type === "floor") return 0.27;
  if (type === "stairs") return 2.47;
  if (type === "sentry") return 2.68;
  if (type === "sentry2") return 3.08;
  return 3.2;
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateNodes(seed) {
  const random = seededRandom(seed);
  const trees = [];
  const ores = [];
  for (let i = 0; i < 32; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 7 + random() * 31;
    const variants = ["normal", "normal", "normal", "orange", "red"];
    trees.push({
      id: `tree-${i}`,
      kind: "tree",
      variant: variants[Math.floor(random() * variants.length)],
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius
    });
  }
  for (let i = 0; i < 16; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 6 + random() * 32;
    const variants = ["normal", "normal", "normal", "green", "blue"];
    ores.push({
      id: `ore-${i}`,
      kind: "ore",
      variant: variants[Math.floor(random() * variants.length)],
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius
    });
  }
  return { trees, ores };
}

function createRoom(code, isPrivate, solo = false) {
  const seed = crypto.randomInt(1, 0x7fffffff);
  return {
    code,
    isPrivate,
    solo,
    seed,
    createdAt: Date.now(),
    players: new Map(),
    bots: [],
    nodes: generateNodes(seed),
    structures: [],
    monsters: [],
    mushroom: { x: 0, z: 0, hp: 3000, maxHp: 3000 },
    wood: 0,
    metal: 0,
    nextMonsterAt: Date.now() + 5000,
    monsterCount: 0,
    nextStructureId: 1
  };
}

function roomSummary(room) {
  return { code: room.code, count: room.players.size, capacity: 8 };
}

function publishRoomList() {
  const publicRooms = [...rooms.values()]
    .filter((room) => !room.isPrivate && !room.solo)
    .map(roomSummary);
  for (const socket of connections.keys()) send(socket, { type: "rooms", rooms: publicRooms });
}

function cleanPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    class: player.class,
    x: player.x,
    z: player.z,
    yaw: player.yaw,
    hp: player.hp,
    maxHp: player.maxHp,
    apples: player.apples,
    minerTool: player.minerTool,
    swords: player.swords,
    sword: player.sword,
    cooldowns: player.cooldowns,
    respawnAt: player.respawnAt,
    frozenUntil: player.frozenUntil,
    shieldUntil: player.shieldUntil,
    isBot: player.isBot === true
  };
}

function allPlayers(room) {
  return [...room.players.values(), ...room.bots];
}

function publishGame(room) {
  const now = Date.now();
  const game = {
    type: "game",
    seed: room.seed,
    solo: room.solo,
    players: allPlayers(room).map(cleanPlayer),
    nodes: room.nodes,
    structures: room.structures,
    monsters: room.monsters,
    mushroom: room.mushroom,
    wood: room.wood,
    metal: room.metal,
    wave: 1 + Math.floor((now - room.createdAt) / 40000),
    survivalSeconds: Math.floor((now - room.createdAt) / 1000)
  };
  for (const socket of room.players.keys()) send(socket, game);
}

function publishPlayers(room) {
  for (const socket of room.players.keys()) {
    send(socket, {
      type: "players",
      players: allPlayers(room).map(cleanPlayer)
    });
  }
}

function assignClass(room) {
  const occupied = new Set([...room.players.values()].map((player) => player.class));
  const activeBaseCount = baseClasses.filter((role) => occupied.has(role)).length;
  if (activeBaseCount < baseClasses.length) {
    const available = baseClasses.filter((role) => !occupied.has(role));
    if (available.length) return available[crypto.randomInt(available.length)];
  }
  const available = classes.filter((role) => !occupied.has(role));
  if (available.length) return available[crypto.randomInt(available.length)];
  return classes[crypto.randomInt(classes.length)];
}

function makePlayer(id, name, playerClass, slot, isBot = false) {
  const angle = slot * Math.PI * 2 / 8;
  const spawnRadius = 7;
  return {
    id,
    name,
    class: playerClass,
    x: Math.cos(angle) * spawnRadius,
    z: Math.sin(angle) * spawnRadius,
    yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
    spawnAngle: angle,
    hp: 100,
    maxHp: 100,
    apples: 0,
    minerTool: "axe",
    swords: playerClass === "fighter" ? ["starter"] : [],
    sword: "starter",
    frozenUntil: 0,
    shieldUntil: 0,
    cooldowns: {},
    respawnAt: 0,
    isBot,
    nextThinkAt: 0,
    aiTarget: null
  };
}

function joinRoom(socket, room, name, soloClass) {
  if (room.players.size >= 8) {
    send(socket, { type: "error", message: "That lobby is full." });
    return;
  }
  const slot = room.players.size;
  const id = crypto.randomUUID();
  const playerClass = room.solo ? soloClass : assignClass(room);
  const player = makePlayer(id, name, playerClass, slot);
  connections.get(socket).room = room.code;
  room.players.set(socket, player);
  if (room.solo) {
    classes.filter((role) => role !== playerClass).forEach((role, index) => {
      room.bots.push(makePlayer(`bot-${role}`, `${role[0].toUpperCase()}${role.slice(1)} Bot`, role, index + 1, true));
    });
  }
  send(socket, {
    type: "joined",
    playerId: id,
    room: { code: room.code, isPrivate: room.isPrivate, solo: room.solo },
    players: allPlayers(room).map(cleanPlayer)
  });
  publishGame(room);
  publishRoomList();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function findBlockingStructure(room, from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared === 0) return null;

  let blocker = null;
  let nearestProgress = Infinity;
  for (const structure of room.structures) {
    if (!["wall", "spikeWall", "stairs"].includes(structure.type)) continue;
    if (structure.y > 0.5) continue;
    const progress = ((structure.x - from.x) * dx + (structure.z - from.z) * dz) / lengthSquared;
    if (progress <= 0 || progress >= 1 || progress >= nearestProgress) continue;
    const closestX = from.x + dx * progress;
    const closestZ = from.z + dz * progress;
    if (Math.hypot(structure.x - closestX, structure.z - closestZ) <= 2.2) {
      blocker = structure;
      nearestProgress = progress;
    }
  }
  return blocker;
}

function hitTarget(room, target, targetType, amount, now) {
  if (targetType === "player") dealDamage(room, target, amount, now);
  else if (targetType === "mushroom") damageMushroom(room, amount);
  else damageStructure(room, target, amount);
}

function nearestMonster(room, player, targetId, maxDistance = 4) {
  const monster = room.monsters.find((candidate) => candidate.id === targetId);
  if (!monster || distance(player, monster) > maxDistance) return null;
  const dx = monster.x - player.x;
  const dz = monster.z - player.z;
  const length = Math.hypot(dx, dz) || 1;
  const facing = (Math.sin(player.yaw) * dx + Math.cos(player.yaw) * dz) / length;
  return facing > -0.15 ? monster : null;
}

function hurtMonster(room, monster, amount, now) {
  monster.hp -= amount;
  if (monster.hp > 0) return false;
  room.monsters = room.monsters.filter((candidate) => candidate !== monster);
  if (!allPlayers(room).some((player) => player.class === "miner")) {
    room.wood += randomInt(2, 4);
    room.metal += randomInt(1, 3);
  }
  return true;
}

function damageMushroom(room, amount) {
  room.mushroom.hp = Math.max(0, room.mushroom.hp - amount);
}

function damageStructure(room, structure, amount) {
  structure.hp = Math.max(0, structure.hp - amount);
  if (structure.hp === 0) {
    const removed = new Set([structure.id]);
    let updated = true;
    while (updated) {
      updated = false;
      for (const candidate of room.structures) {
        if (candidate.supportId && removed.has(candidate.supportId) && !removed.has(candidate.id)) {
          removed.add(candidate.id);
          updated = true;
        }
      }
    }
    room.structures = room.structures.filter((candidate) => !removed.has(candidate.id));
  }
}

function dealDamage(room, player, amount, now) {
  const shield = player.shieldUntil > now ? 0.45 : 1;
  player.hp = Math.max(0, player.hp - amount * shield);
  if (player.hp === 0 && !player.respawnAt && room.mushroom.hp > 0) {
    player.respawnAt = now + 10000;
  }
}

function cooldownReady(player, action, now) {
  return now >= (player.cooldowns[action] || 0);
}

function startCooldown(player, action, now, duration) {
  player.cooldowns[action] = now + duration;
}

function handleAction(room, player, message, now) {
  if (message.type === "state") {
    const { x, z, yaw } = message;
    if (![x, z, yaw].every(Number.isFinite) || Math.abs(x) > 60 || Math.abs(z) > 60 || Math.abs(yaw) > 1000) return;
    if (player.hp <= 0) return;
    player.x = x;
    player.z = z;
    player.yaw = yaw;
    return;
  }

  if (message.type === "switchTool") {
    if (player.class !== "miner" || !cooldownReady(player, "switchTool", now)) return;
    player.minerTool = player.minerTool === "axe" ? "pickaxe" : "axe";
    startCooldown(player, "switchTool", now, 500);
    return;
  }

  if (player.hp <= 0) return;
  if (message.type === "harvest") {
    if (player.class !== "miner" || !cooldownReady(player, "harvest", now)
      || (message.kind === "tree" && player.minerTool !== "axe")
      || (message.kind === "ore" && player.minerTool !== "pickaxe")
      || !["tree", "ore"].includes(message.kind)) return;
    const nodeList = message.kind === "tree" ? room.nodes.trees : room.nodes.ores;
    const nodeIndex = nodeList.findIndex((node) => node.id === message.nodeId);
    const node = nodeList[nodeIndex];
    if (!node || distance(player, node) > 4) return;
    startCooldown(player, "harvest", now, 750);
    const range = node.variant === "red" || node.variant === "blue" ? [3, 5]
      : node.variant === "orange" || node.variant === "green" ? [2, 4] : [1, 3];
    if (message.kind === "tree") {
      room.wood += randomInt(...range);
      if (randomInt(0, 2) === 0) player.apples++;
    } else {
      room.metal += randomInt(...range);
    }
    nodeList.splice(nodeIndex, 1);
    return;
  }

  if (message.type === "attack") {
    if (!cooldownReady(player, "attack", now)) return;
    const monster = nearestMonster(room, player, message.targetId, 4.5);
    if (!monster) return;
    const sword = player.class === "fighter" ? player.sword : "unarmed";
    const damage = sword === "ember" ? 27 : sword === "storm" ? 23 : sword === "iron" ? 20
      : player.class === "fighter" ? 12 : 5;
    startCooldown(player, "attack", now, sword === "storm" ? 700 : 550);
    hurtMonster(room, monster, damage, now);
    if (sword === "ember" && room.monsters.includes(monster)) monster.burnUntil = now + 2200;
    if (sword === "storm") {
      for (const nearby of room.monsters) {
        if (nearby !== monster && distance(monster, nearby) < 3) hurtMonster(room, nearby, 8, now);
      }
    }
    return;
  }

  if (message.type === "craftSword") {
    if (player.class !== "fighter" || !cooldownReady(player, "craftSword", now)) return;
    const prices = { iron: 15, ember: 35, storm: 60 };
    const cost = prices[message.sword];
    if (!cost || player.swords.includes(message.sword)) return;
    if (room.metal < cost) return;
    room.metal -= cost;
    player.swords.push(message.sword);
    player.sword = message.sword;
    startCooldown(player, "craftSword", now, 1000);
    return;
  }

  if (message.type === "switchSword") {
    if (player.class !== "fighter" || !cooldownReady(player, "switchSword", now)) return;
    const index = player.swords.indexOf(player.sword);
    player.sword = player.swords[(index + 1) % player.swords.length];
    startCooldown(player, "switchSword", now, 500);
    return;
  }

  if (message.type === "build") {
    if (!cooldownReady(player, "build", now)) return;
    const builderCosts = {
      wall: [10, 0], floor: [10, 0], stairs: [10, 0], spikeWall: [20, 0]
    };
    const engineerCosts = {
      sentry: [20, 10], sentry2: [35, 25]
    };
    const costs = player.class === "builder" ? builderCosts : player.class === "engineer" ? engineerCosts : null;
    const cost = costs && costs[message.structure];
    if (!cost || room.structures.length >= 120) return;
    const target = { x: Number(message.x), z: Number(message.z) };
    if (!Number.isFinite(target.x) || !Number.isFinite(target.z)) return;
    const support = typeof message.snapToId === "string"
      ? room.structures.find((structure) => structure.id === message.snapToId)
      : null;
    if (message.snapToId && !support) return;
    if (distance(player, support || target) > 7) return;
    if (room.wood < cost[0] || room.metal < cost[1]) return;
    let x = Math.round(target.x / 4) * 4;
    let z = Math.round(target.z / 4) * 4;
    let y = 0;
    let yaw = snapAngle(Number.isFinite(message.yaw) ? message.yaw : player.yaw);
    if (support) {
      const localSide = message.snapSide;
      const wallPlacement = message.structure === "wall" || message.structure === "spikeWall";
      if (wallPlacement && !["wall", "spikeWall"].includes(support.type)) return;
      if (message.structure === "floor" && support.type !== "floor") return;
      if (message.structure === "stairs" && !["floor", "wall", "spikeWall", "stairs"].includes(support.type)) return;
      if (message.structure.startsWith("sentry") && !["floor", "wall", "spikeWall", "stairs"].includes(support.type)) return;

      if (wallPlacement || message.structure === "floor") {
        const validSides = wallPlacement ? ["x+", "x-", "corner"] : ["x+", "x-", "z+", "z-"];
        if (!validSides.includes(localSide)) return;
        const rotation = Math.PI - support.yaw;
        if (localSide === "corner") {
          const corner = message.snapCorner;
          if (!wallPlacement || !corner || ![-1, 1].includes(corner.edge) || ![-1, 1].includes(corner.face)) return;
          yaw = snapAngle(Number.isFinite(message.yaw) ? message.yaw : player.yaw);
          if (Math.abs(Math.sin(yaw - support.yaw)) < 0.99) return;
          const cornerOffset = 2.21;
          x = Number((support.x + Math.cos(rotation) * corner.edge * cornerOffset
            + Math.sin(rotation) * corner.face * cornerOffset).toFixed(2));
          z = Number((support.z - Math.sin(rotation) * corner.edge * cornerOffset
            + Math.cos(rotation) * corner.face * cornerOffset).toFixed(2));
        } else {
          const localX = localSide === "x+" ? 4 : localSide === "x-" ? -4 : 0;
          const localZ = localSide === "z+" ? 4 : localSide === "z-" ? -4 : 0;
          x = Number((support.x + Math.cos(rotation) * localX + Math.sin(rotation) * localZ).toFixed(2));
          z = Number((support.z - Math.sin(rotation) * localX + Math.cos(rotation) * localZ).toFixed(2));
          yaw = support.yaw;
        }
        y = support.y || 0;
      } else if (message.structure === "stairs") {
        if (localSide !== "front") return;
        x = Number((support.x + Math.sin(yaw) * 4).toFixed(2));
        z = Number((support.z + Math.cos(yaw) * 4).toFixed(2));
        y = support.y || 0;
      } else {
        if (localSide !== "top") return;
        x = support.x;
        z = support.z;
        y = (support.y || 0) + structureTopHeight(support.type);
      }
    }
    const sentryOnSupport = support && message.structure.startsWith("sentry");
    if (room.structures.some((structure) => structure.x === x && structure.z === z
      && !(sentryOnSupport && structure.id === support.id)
      && !(structure.type === "floor" && message.structure !== "floor")
      && !(message.structure === "floor" && structure.type !== "floor"))) return;
    room.wood -= cost[0];
    room.metal -= cost[1];
    const hitPoints = {
      wall: 500, floor: 350, stairs: 400, spikeWall: 650, sentry: 300, sentry2: 500
    }[message.structure];
    startCooldown(player, "build", now, 650);
    room.structures.push({
      id: `structure-${room.nextStructureId++}`,
      type: message.structure,
      x,
      z,
      y,
      yaw,
      supportId: support?.id || null,
      hp: hitPoints,
      maxHp: hitPoints,
      owner: player.name,
      cooldown: 0
    });
    return;
  }

  if (message.type === "spell") {
    if (player.class !== "mage") return;
    const spells = {
      bolt: [1400, 13], burst: [5000, 32],
      ward: [9000, 0], aegis: [18000, 0],
      mend: [8000, 0], renewal: [22000, 0]
    };
    const spell = spells[message.spell];
    if (!spell || !cooldownReady(player, message.spell, now)) return;
    startCooldown(player, message.spell, now, spell[0]);
    if (message.spell === "bolt" || message.spell === "burst") {
      const monster = nearestMonster(room, player, message.targetId, 20);
      if (monster) hurtMonster(room, monster, spell[1], now);
      return;
    }
    if (message.spell === "ward" || message.spell === "aegis") {
      player.shieldUntil = now + (message.spell === "ward" ? 4500 : 10000);
      return;
    }
    const target = allPlayers(room).find((candidate) => candidate.id === message.targetId) || player;
    if (distance(player, target) < 16) {
      if (target.hp <= 0) return;
      target.hp = Math.min(target.maxHp, target.hp + (message.spell === "mend" ? 25 : 55));
      target.respawnAt = 0;
    }
    return;
  }

  if (message.type === "eatApple" && player.apples > 0 && cooldownReady(player, "eatApple", now)) {
    player.apples--;
    player.hp = Math.min(player.maxHp, player.hp + 25);
    player.respawnAt = 0;
    startCooldown(player, "eatApple", now, 1200);
    return;
  }

  if (message.type === "giveApple" && player.apples > 0 && cooldownReady(player, "giveApple", now)) {
    const target = allPlayers(room).find((candidate) => candidate.id === message.targetId);
    if (target && target !== player && distance(player, target) <= 5) {
      player.apples--;
      target.apples++;
      startCooldown(player, "giveApple", now, 1000);
    }
  }
}

function spawnMonster(room, now, wave) {
  if (room.monsters.length >= 18) return;
  const unlocked = wave === 1 ? ["ground"] : wave === 2 ? ["ground", "crawler", "fast"]
    : wave === 3 ? ["ground", "crawler", "fast", "archer", "exploder", "flying"]
      : ["ground", "crawler", "fast", "archer", "exploder", "flying", "freezer"];
  const type = wave >= 2 && randomInt(1, 100) <= 3
    ? "ogre"
    : unlocked[room.monsterCount % unlocked.length];
  const angle = crypto.randomInt(0, 6283) / 1000;
  const radius = 25 + crypto.randomInt(0, 700) / 100;
  const strength = randomInt(50, 150) / 100;
  const baseHealth = type === "ogre" ? 300 + wave * 75 : 30 + wave * 7;
  const hp = Math.max(1, Math.round(baseHealth * strength));
  room.monsters.push({
    id: `monster-${room.monsterCount++}`,
    type,
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius,
    hp,
    maxHp: hp,
    strength,
    brightness: 2 - strength,
    cooldown: 0,
    fuseAt: 0,
    freezeStartedAt: 0,
    burnUntil: 0
  });
  room.nextMonsterAt = now + Math.max(900, 5200 - wave * 260);
}

function closestFrom(origin, candidates) {
  return candidates.reduce((closest, candidate) =>
    !closest || distance(origin, candidate) < distance(origin, closest) ? candidate : closest, null);
}

function moveBot(bot, dt) {
  const target = bot.aiTarget;
  if (!target || bot.hp <= 0 || bot.frozenUntil > Date.now()) return;
  const dx = target.x - bot.x;
  const dz = target.z - bot.z;
  const remaining = Math.hypot(dx, dz);
  bot.yaw = Math.atan2(dx, dz);
  if (remaining <= target.stopDistance) {
    bot.aiTarget = null;
    return;
  }
  const distanceToMove = Math.min(remaining - target.stopDistance, 4 * dt);
  bot.x += dx / remaining * distanceToMove;
  bot.z += dz / remaining * distanceToMove;
}

function botAttack(room, bot, monster, now) {
  if (!monster) {
    bot.aiTarget = { x: 0, z: 5, stopDistance: 1.5 };
    return;
  }
  const separation = distance(bot, monster);
  if (separation <= 4.2) {
    bot.yaw = Math.atan2(monster.x - bot.x, monster.z - bot.z);
    handleAction(room, bot, { type: "attack", targetId: monster.id }, now);
  } else {
    bot.aiTarget = { x: monster.x, z: monster.z, stopDistance: 3.8 };
  }
}

const builderSites = [
  { x: 4, z: 0 }, { x: -4, z: 0 }, { x: 0, z: 4 }, { x: 0, z: -4 },
  { x: 4, z: 4 }, { x: -4, z: 4 }, { x: 4, z: -4 }, { x: -4, z: -4 }
];
const engineerSites = [
  { x: 8, z: 0 }, { x: -8, z: 0 }, { x: 0, z: 8 }, { x: 0, z: -8 },
  { x: 8, z: 8 }, { x: -8, z: 8 }, { x: 8, z: -8 }, { x: -8, z: -8 }
];

function runBotAI(room, now, dt) {
  for (const bot of room.bots) {
    if (bot.hp <= 0) continue;
    if (now >= bot.nextThinkAt) {
      bot.nextThinkAt = now + 350;
      bot.aiTarget = null;
      if (bot.apples > 0 && bot.hp <= 70) {
        handleAction(room, bot, { type: "eatApple" }, now);
      }

      const nearestMonster = closestFrom(bot, room.monsters);
      if (bot.class === "miner") {
        if (nearestMonster && distance(bot, nearestMonster) < 5) {
          botAttack(room, bot, nearestMonster, now);
        } else {
          const engineerNeedsSentry = room.bots.some((member) => member.class === "engineer")
            && !room.structures.some((structure) => structure.type.startsWith("sentry"));
          let kind = null;
          if (engineerNeedsSentry) {
            if (room.metal < 10) kind = "ore";
            else if (room.wood < 20) kind = "tree";
          } else {
            const needsWood = room.wood < 35;
            const needsMetal = room.metal < 25;
            if (needsWood && needsMetal) kind = room.wood / 35 <= room.metal / 25 ? "tree" : "ore";
            else if (needsWood) kind = "tree";
            else if (needsMetal) kind = "ore";
          }
          const nodes = kind === "tree" ? room.nodes.trees : kind === "ore" ? room.nodes.ores : [];
          const node = closestFrom(bot, nodes);
          const requiredTool = kind === "tree" ? "axe" : "pickaxe";
          if (node && bot.minerTool !== requiredTool) {
            handleAction(room, bot, { type: "switchTool" }, now);
          } else if (node && distance(bot, node) <= 3.8) {
            handleAction(room, bot, { type: "harvest", kind, nodeId: node.id, tool: bot.minerTool }, now);
          } else if (node) {
            bot.aiTarget = { x: node.x, z: node.z, stopDistance: 3 };
          } else {
            botAttack(room, bot, nearestMonster, now);
          }
        }
      } else if (bot.class === "fighter") {
        botAttack(room, bot, nearestMonster, now);
      } else if (bot.class === "builder") {
        const waitForSentry = room.bots.some((member) => member.class === "engineer")
          && !room.structures.some((structure) => structure.type.startsWith("sentry"));
        const site = builderSites.find((candidate) =>
          !room.structures.some((structure) => structure.x === candidate.x && structure.z === candidate.z));
        if (site && room.wood >= 10 && !waitForSentry) {
          if (distance(bot, site) <= 6.5) {
            const structure = room.wood >= 20 ? "spikeWall" : "wall";
            handleAction(room, bot, { type: "build", structure, x: site.x, z: site.z, yaw: 0 }, now);
          } else {
            bot.aiTarget = { ...site, stopDistance: 5.5 };
          }
        } else if (nearestMonster && distance(bot, nearestMonster) < 5) {
          botAttack(room, bot, nearestMonster, now);
        }
      } else if (bot.class === "engineer") {
        const sentryCount = room.structures.filter((structure) => structure.type.startsWith("sentry")).length;
        const structure = room.wood >= 35 && room.metal >= 25 ? "sentry2"
          : room.wood >= 20 && room.metal >= 10 ? "sentry" : null;
        const site = sentryCount < 6 && engineerSites.find((candidate) =>
          !room.structures.some((placed) => placed.x === candidate.x && placed.z === candidate.z));
        if (structure && site) {
          if (distance(bot, site) <= 6.5) {
            handleAction(room, bot, { type: "build", structure, x: site.x, z: site.z, yaw: 0 }, now);
          } else {
            bot.aiTarget = { ...site, stopDistance: 5.5 };
          }
        } else if (nearestMonster && distance(bot, nearestMonster) < 5) {
          botAttack(room, bot, nearestMonster, now);
        }
      } else if (bot.class === "mage") {
        const injured = allPlayers(room)
          .filter((player) => player.hp > 0 && player.hp < player.maxHp - 25 && distance(bot, player) < 16)
          .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (injured && now >= (bot.cooldowns.renewal || 0)) {
          handleAction(room, bot, { type: "spell", spell: "renewal", targetId: injured.id }, now);
        } else if (nearestMonster && distance(bot, nearestMonster) <= 20) {
          bot.yaw = Math.atan2(nearestMonster.x - bot.x, nearestMonster.z - bot.z);
          const spell = nearestMonster.hp > 30 && now >= (bot.cooldowns.burst || 0) ? "burst"
            : now >= (bot.cooldowns.bolt || 0) ? "bolt"
              : now >= (bot.cooldowns.burst || 0) ? "burst" : null;
          if (spell) handleAction(room, bot, { type: "spell", spell, targetId: nearestMonster.id }, now);
        }
        if (nearestMonster && distance(bot, nearestMonster) < 4 && now >= (bot.cooldowns.ward || 0)) {
          handleAction(room, bot, { type: "spell", spell: "ward" }, now);
        }
      }
    }
    moveBot(bot, dt);
  }
}

function updateRoom(room, now, dt) {
  const wave = 1 + Math.floor((now - room.createdAt) / 40000);
  if (now >= room.nextMonsterAt) spawnMonster(room, now, wave);

  for (const player of allPlayers(room)) {
    if (player.hp <= 0 && room.mushroom.hp <= 0) {
      player.respawnAt = 0;
    } else if (player.hp <= 0 && player.respawnAt && now >= player.respawnAt) {
      player.hp = player.maxHp;
      player.respawnAt = 0;
      player.x = Math.cos(player.spawnAngle) * 7;
      player.z = Math.sin(player.spawnAngle) * 7;
    }
  }

  runBotAI(room, now, dt);

  for (const structure of room.structures) {
    if (!structure.type.startsWith("sentry") && structure.type !== "spikeWall") continue;
    if (structure.type === "spikeWall" && now >= structure.cooldown) {
      for (const monster of [...room.monsters]) {
        if (distance(structure, monster) < 2.5) hurtMonster(room, monster, 15, now);
      }
      structure.cooldown = now + 800;
      continue;
    }
    if (!structure.type.startsWith("sentry") || now < structure.cooldown) continue;
    let target = null;
    let nearest = 10;
    for (const monster of room.monsters) {
      const distanceToMonster = distance(structure, monster);
      if (distanceToMonster < nearest) {
        target = monster;
        nearest = distanceToMonster;
      }
    }
    if (target) {
      hurtMonster(room, target, structure.type === "sentry2" ? 18 : 10, now);
      structure.cooldown = now + (structure.type === "sentry2" ? 550 : 800);
    }
  }

  for (const monster of [...room.monsters]) {
    if (monster.burnUntil > now && now % 1000 < 100) {
      if (hurtMonster(room, monster, 4, now)) continue;
    }
    const alivePlayers = allPlayers(room).filter((player) => player.hp > 0);
    const nearestPlayer = alivePlayers.length
      ? alivePlayers.reduce((best, candidate) =>
        distance(candidate, monster) < distance(best, monster) ? candidate : best)
      : null;
    let targetType = room.mushroom.hp > 0 ? "mushroom" : "player";
    let target = room.mushroom.hp > 0 ? room.mushroom : nearestPlayer;
    if (!target) continue;
    if (nearestPlayer && distance(nearestPlayer, monster) < 5) {
      target = nearestPlayer;
      targetType = "player";
    }
    if (targetType === "mushroom") {
      const blocker = findBlockingStructure(room, monster, target);
      if (blocker) {
        target = blocker;
        targetType = "structure";
      }
    }
    const separation = distance(target, monster);
    const damage = (7 + wave * 1.4) * monster.strength * (monster.type === "ogre" ? 1.5 : 1);

    if (monster.type === "exploder") {
      if (monster.fuseAt) {
        if (now >= monster.fuseAt) {
          for (const player of alivePlayers) {
            if (distance(player, monster) < 5) {
              dealDamage(room, player, (24 + wave * 2) * monster.strength, now);
            }
          }
          if (room.mushroom.hp > 0 && distance(room.mushroom, monster) < 5) {
            damageMushroom(room, (24 + wave * 2) * monster.strength);
          }
          for (const structure of [...room.structures]) {
            if (distance(structure, monster) < 5) {
              damageStructure(room, structure, (24 + wave * 2) * monster.strength);
            }
          }
          room.monsters = room.monsters.filter((candidate) => candidate !== monster);
          continue;
        }
      } else if (separation < 3) {
        monster.fuseAt = now + 1500;
      }
    } else if (monster.type === "freezer" && targetType === "player") {
      if (separation < 2.4) {
        monster.freezeStartedAt ||= now;
        if (now - monster.freezeStartedAt >= 700) {
          target.frozenUntil = now + 3000;
          room.monsters = room.monsters.filter((candidate) => candidate !== monster);
          continue;
        }
      } else {
        monster.freezeStartedAt = 0;
      }
    } else if (monster.type === "fast" && targetType === "player") {
      if (separation < 1.6 && now >= monster.cooldown) {
        room.wood = Math.max(0, room.wood - randomInt(1, 3));
        room.metal = Math.max(0, room.metal - randomInt(1, 2));
        room.monsters = room.monsters.filter((candidate) => candidate !== monster);
        continue;
      }
    } else if (monster.type === "archer") {
      if (separation < 10 && now >= monster.cooldown) {
        hitTarget(room, target, targetType, damage, now);
        monster.cooldown = now + 1800;
      }
    } else if (separation < 1.6 && now >= monster.cooldown) {
      hitTarget(room, target, targetType, damage, now);
      monster.cooldown = now + 1000;
    }

    if (monster.fuseAt && monster.type === "exploder") continue;
    const speed = monster.type === "ogre" ? 1.25 : monster.type === "fast" ? 4.2 : monster.type === "crawler" ? 1.5
      : monster.type === "flying" ? 2.8 : monster.type === "archer" && separation < 7 ? 0 : 2.1;
    if (separation > 1.3 && speed > 0) {
      monster.x += ((target.x - monster.x) / (separation || 1)) * speed * dt;
      monster.z += ((target.z - monster.z) / (separation || 1)) * speed * dt;
    }
  }

  const players = allPlayers(room);
  if (players.length > 0 && players.every((player) => player.hp <= 0)) {
    for (const socket of room.players.keys()) {
      const client = connections.get(socket);
      if (client) client.room = null;
      send(socket, { type: "gameOver", message: "Everyone fell. The forest returns you to the lobby." });
    }
    room.players.clear();
    room.bots.length = 0;
    rooms.delete(room.code);
    publishRoomList();
  }
}

function removeFromRoom(socket) {
  const client = connections.get(socket);
  if (!client || !client.room) return;
  const room = rooms.get(client.room);
  client.room = null;
  if (!room) return;
  room.players.delete(socket);
  if (room.players.size === 0) rooms.delete(room.code);
  else {
    publishGame(room);
    publishRoomList();
  }
  publishRoomList();
}

function handleMessage(socket, raw) {
  let message;
  try {
    message = JSON.parse(raw.toString());
  } catch {
    send(socket, { type: "error", message: "Invalid message." });
    return;
  }
  if (!message || typeof message.type !== "string") {
    send(socket, { type: "error", message: "Invalid message." });
    return;
  }

  const client = connections.get(socket);
  if (message.type === "create") {
    if (message.visibility === "solo") {
      if (!classes.includes(message.class)) {
        send(socket, { type: "error", message: "Choose one of the five classes for solo mode." });
        return;
      }
      if (client.room) removeFromRoom(socket);
      const room = createRoom(makeCode(), true, true);
      rooms.set(room.code, room);
      joinRoom(socket, room, safeName(message.name), message.class);
      return;
    }
    if (message.visibility !== "public" && message.visibility !== "private") {
      send(socket, { type: "error", message: "Choose a public or private lobby." });
      return;
    }
    const requestedCode = typeof message.code === "string" ? message.code.trim().toUpperCase() : "";
    if (message.visibility === "private" && requestedCode && !/^[A-Z0-9]{3}$/.test(requestedCode)) {
      send(socket, { type: "error", message: "Private lobby codes must be exactly three letters or numbers." });
      return;
    }
    const code = message.visibility === "private" && requestedCode ? requestedCode : makeCode();
    if (rooms.has(code)) {
      send(socket, { type: "error", message: "That lobby code is already in use. Choose another three-character code." });
      return;
    }
    if (client.room) removeFromRoom(socket);
    const room = createRoom(code, message.visibility === "private");
    rooms.set(code, room);
    joinRoom(socket, room, safeName(message.name));
    return;
  }

  if (message.type === "join") {
    const code = typeof message.code === "string" ? message.code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9]{3}$/.test(code)) {
      send(socket, { type: "error", message: "Enter a three-letter or number lobby code." });
      return;
    }
    const room = rooms.get(code);
    if (!room || room.solo) {
      send(socket, { type: "error", message: "Lobby not found. Check the invite code or refresh the list." });
      return;
    }
    if (client.room) removeFromRoom(socket);
    joinRoom(socket, room, safeName(message.name));
    return;
  }

  if (message.type === "leave") {
    removeFromRoom(socket);
    send(socket, { type: "left" });
    return;
  }

  const room = rooms.get(client.room);
  const player = room && room.players.get(socket);
  if (room && player) handleAction(room, player, message, Date.now());
}

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  let file = publicFiles.get(pathname);
  if (!file && pathname.startsWith("/vendor/three/")) {
    const name = pathname.slice("/vendor/three/".length);
    if (/^[a-zA-Z0-9._-]+\.js$/.test(name) && !name.includes("..")) {
      file = [path.join("node_modules", "three", "build", name), "text/javascript; charset=utf-8"];
    }
  }
  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  fs.readFile(path.join(root, file[0]), (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": file[1],
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(content);
  });
});

const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on("upgrade", (request, socket, head) => {
  if (new URL(request.url, "http://localhost").pathname !== "/multiplayer") {
    socket.destroy();
    return;
  }
  webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
    webSocketServer.emit("connection", webSocket);
  });
});

webSocketServer.on("connection", (socket) => {
  connections.set(socket, { room: null });
  send(socket, { type: "connected" });
  publishRoomList();
  socket.on("message", (raw) => handleMessage(socket, raw));
  socket.on("close", () => {
    removeFromRoom(socket);
    connections.delete(socket);
  });
  socket.on("error", (error) => console.error("WebSocket error:", error.message));
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    updateRoom(room, now, 0.1);
    publishGame(room);
  }
}, 100).unref();

server.listen(port, "0.0.0.0", () => {
  console.log(`Forest Walk multiplayer server listening on http://localhost:${port}`);
});
