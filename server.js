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
    code = Array.from({ length: 6 }, () => codeAlphabet[crypto.randomInt(codeAlphabet.length)]).join("");
  } while (rooms.has(code));
  return code;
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
  for (let i = 0; i < 68; i++) {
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
  for (let i = 0; i < 38; i++) {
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

function createRoom(code, isPrivate) {
  const seed = crypto.randomInt(1, 0x7fffffff);
  return {
    code,
    isPrivate,
    seed,
    createdAt: Date.now(),
    players: new Map(),
    nodes: generateNodes(seed),
    structures: [],
    monsters: [],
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
    .filter((room) => !room.isPrivate)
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
    swords: player.swords,
    sword: player.sword,
    frozenUntil: player.frozenUntil,
    shieldUntil: player.shieldUntil
  };
}

function publishGame(room) {
  const now = Date.now();
  const game = {
    type: "game",
    seed: room.seed,
    players: [...room.players.values()].map(cleanPlayer),
    nodes: room.nodes,
    structures: room.structures,
    monsters: room.monsters,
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
      players: [...room.players.values()].map(cleanPlayer)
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

function joinRoom(socket, room, name) {
  if (room.players.size >= 8) {
    send(socket, { type: "error", message: "That lobby is full." });
    return;
  }
  const id = crypto.randomUUID();
  const slot = room.players.size;
  const angle = slot * Math.PI * 2 / 8;
  const playerClass = assignClass(room);
  const player = {
    id,
    name,
    class: playerClass,
    x: Math.cos(angle) * 2,
    z: Math.sin(angle) * 2,
    yaw: angle + Math.PI,
    hp: 100,
    maxHp: 100,
    apples: 0,
    swords: playerClass === "fighter" ? ["starter"] : [],
    sword: "starter",
    frozenUntil: 0,
    shieldUntil: 0,
    cooldowns: {},
    lastActionAt: 0,
    respawnAt: 0
  };
  connections.get(socket).room = room.code;
  room.players.set(socket, player);
  send(socket, {
    type: "joined",
    playerId: id,
    room: { code: room.code, isPrivate: room.isPrivate },
    players: [...room.players.values()].map(cleanPlayer)
  });
  publishGame(room);
  publishRoomList();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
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
  if (![...room.players.values()].some((player) => player.class === "miner")) {
    room.wood += randomInt(2, 4);
    room.metal += randomInt(1, 3);
  }
  return true;
}

function dealDamage(player, amount, now) {
  const shield = player.shieldUntil > now ? 0.45 : 1;
  player.hp = Math.max(0, player.hp - amount * shield);
  if (player.hp === 0 && !player.respawnAt) player.respawnAt = now + 8000;
}

function handleAction(room, player, message, now) {
  if (message.type === "state") {
    const { x, z, yaw } = message;
    if (![x, z, yaw].every(Number.isFinite) || Math.abs(x) > 60 || Math.abs(z) > 60 || Math.abs(yaw) > 1000) return;
    player.x = x;
    player.z = z;
    player.yaw = yaw;
    return;
  }

  if (now < player.lastActionAt) return;
  if (message.type === "harvest") {
    if (player.class !== "miner") return;
    const nodeList = message.kind === "tree" ? room.nodes.trees : room.nodes.ores;
    const nodeIndex = nodeList.findIndex((node) => node.id === message.nodeId);
    const node = nodeList[nodeIndex];
    if (!node || distance(player, node) > 4) return;
    player.lastActionAt = now + 750;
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
    if (now < (player.cooldowns.attack || 0)) return;
    const monster = nearestMonster(room, player, message.targetId, 4.5);
    if (!monster) return;
    const sword = player.class === "fighter" ? player.sword : "unarmed";
    const damage = sword === "ember" ? 27 : sword === "storm" ? 23 : sword === "iron" ? 20
      : player.class === "fighter" ? 12 : 5;
    player.cooldowns.attack = now + (sword === "storm" ? 700 : 550);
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
    if (player.class !== "fighter") return;
    const prices = { iron: 15, ember: 35, storm: 60 };
    const cost = prices[message.sword];
    if (!cost || player.swords.includes(message.sword)) return;
    if (room.metal < cost) return;
    room.metal -= cost;
    player.swords.push(message.sword);
    player.sword = message.sword;
    return;
  }

  if (message.type === "switchSword") {
    if (player.class !== "fighter") return;
    const index = player.swords.indexOf(player.sword);
    player.sword = player.swords[(index + 1) % player.swords.length];
    return;
  }

  if (message.type === "build") {
    const builderCosts = {
      wall: [10, 0], floor: [10, 0], stairs: [10, 0], spikeWall: [20, 0]
    };
    const engineerCosts = {
      sentry: [20, 10], sentry2: [35, 25]
    };
    const costs = player.class === "builder" ? builderCosts : player.class === "engineer" ? engineerCosts : null;
    const cost = costs && costs[message.structure];
    if (!cost || room.structures.length >= 120 || distance(player, message) > 3.5) return;
    if (room.wood < cost[0] || room.metal < cost[1]) return;
    room.wood -= cost[0];
    room.metal -= cost[1];
    const yaw = Number.isFinite(message.yaw) ? message.yaw : player.yaw;
    const x = Math.round((player.x + Math.sin(yaw) * 3) / 2) * 2;
    const z = Math.round((player.z + Math.cos(yaw) * 3) / 2) * 2;
    room.structures.push({
      id: `structure-${room.nextStructureId++}`,
      type: message.structure,
      x,
      z,
      yaw,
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
    if (!spell || now < (player.cooldowns[message.spell] || 0)) return;
    player.cooldowns[message.spell] = now + spell[0];
    if (message.spell === "bolt" || message.spell === "burst") {
      const monster = nearestMonster(room, player, message.targetId, 20);
      if (monster) hurtMonster(room, monster, spell[1], now);
      return;
    }
    if (message.spell === "ward" || message.spell === "aegis") {
      player.shieldUntil = now + (message.spell === "ward" ? 4500 : 10000);
      return;
    }
    const target = [...room.players.values()].find((candidate) => candidate.id === message.targetId) || player;
    if (distance(player, target) < 16) {
      target.hp = Math.min(target.maxHp, target.hp + (message.spell === "mend" ? 25 : 55));
      target.respawnAt = 0;
    }
    return;
  }

  if (message.type === "eatApple" && player.apples > 0) {
    player.apples--;
    player.hp = Math.min(player.maxHp, player.hp + 25);
    player.respawnAt = 0;
    return;
  }

  if (message.type === "giveApple" && player.apples > 0) {
    const target = [...room.players.values()].find((candidate) => candidate.id === message.targetId);
    if (target && target !== player && distance(player, target) <= 5) {
      player.apples--;
      target.apples++;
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

function updateRoom(room, now, dt) {
  const wave = 1 + Math.floor((now - room.createdAt) / 40000);
  if (now >= room.nextMonsterAt) spawnMonster(room, now, wave);

  for (const player of room.players.values()) {
    if (player.hp <= 0 && player.respawnAt && now >= player.respawnAt) {
      player.hp = player.maxHp;
      player.respawnAt = 0;
      player.x = 0;
      player.z = 0;
    }
  }

  for (const structure of room.structures) {
    if (structure.type === "spikeWall" && now >= structure.cooldown) {
      for (const monster of [...room.monsters]) {
        if (distance(structure, monster) < 2.2) hurtMonster(room, monster, 15, now);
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
    const alivePlayers = [...room.players.values()].filter((player) => player.hp > 0);
    if (alivePlayers.length === 0) continue;
    const target = alivePlayers.reduce((best, candidate) =>
      distance(candidate, monster) < distance(best, monster) ? candidate : best);
    const separation = distance(target, monster);
    const damage = (7 + wave * 1.4) * monster.strength * (monster.type === "ogre" ? 1.5 : 1);

    if (monster.type === "exploder") {
      if (monster.fuseAt) {
        if (now >= monster.fuseAt) {
          for (const player of alivePlayers) {
            if (distance(player, monster) < 5) dealDamage(player, (24 + wave * 2) * monster.strength, now);
          }
          room.monsters = room.monsters.filter((candidate) => candidate !== monster);
          continue;
        }
      } else if (separation < 3) {
        monster.fuseAt = now + 1500;
      }
    } else if (monster.type === "freezer") {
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
    } else if (monster.type === "fast") {
      if (separation < 1.6 && now >= monster.cooldown) {
        room.wood = Math.max(0, room.wood - randomInt(1, 3));
        room.metal = Math.max(0, room.metal - randomInt(1, 2));
        room.monsters = room.monsters.filter((candidate) => candidate !== monster);
        continue;
      }
    } else if (monster.type === "archer") {
      if (separation < 10 && now >= monster.cooldown) {
        dealDamage(target, damage, now);
        monster.cooldown = now + 1800;
      }
    } else if (separation < 1.6 && now >= monster.cooldown) {
      dealDamage(target, damage, now);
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
    if (client.room) removeFromRoom(socket);
    if (message.visibility !== "public" && message.visibility !== "private") {
      send(socket, { type: "error", message: "Choose a public or private lobby." });
      return;
    }
    const code = makeCode();
    const room = createRoom(code, message.visibility === "private");
    rooms.set(code, room);
    joinRoom(socket, room, safeName(message.name));
    return;
  }

  if (message.type === "join") {
    if (client.room) removeFromRoom(socket);
    const code = typeof message.code === "string" ? message.code.trim().toUpperCase() : "";
    const room = rooms.get(code);
    if (!room) {
      send(socket, { type: "error", message: "Lobby not found. Check the invite code or refresh the list." });
      return;
    }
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
