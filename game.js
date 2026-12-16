import * as THREE from "three";

const canvas = document.querySelector("#game");
const startScreen = document.querySelector("#startScreen");
const playerNameInput = document.querySelector("#playerName");
const createPublicButton = document.querySelector("#createPublicButton");
const createPrivateButton = document.querySelector("#createPrivateButton");
const lobbyStatus = document.querySelector("#lobbyStatus");
const lobbyList = document.querySelector("#lobbyList");
const joinPrivateForm = document.querySelector("#joinPrivateForm");
const joinPrivateButton = joinPrivateForm.querySelector('button[type="submit"]');
const inviteCodeInput = document.querySelector("#inviteCode");
const roomPanel = document.querySelector("#roomPanel");
const roomLabel = document.querySelector("#roomLabel");
const copyCodeButton = document.querySelector("#copyCodeButton");
const leaveButton = document.querySelector("#leaveButton");
const messageBox = document.querySelector("#message");
const targetPrompt = document.querySelector("#targetPrompt");
const toolHint = document.querySelector("#toolHint");
const className = document.querySelector("#className");
const healthFill = document.querySelector("#healthFill");
const healthText = document.querySelector("#healthText");
const woodCount = document.querySelector("#woodCount");
const metalCount = document.querySelector("#metalCount");
const appleCount = document.querySelector("#appleCount");
const partyRoster = document.querySelector("#partyRoster");
const hotbar = document.querySelector("#hotbar");
const waveLabel = document.querySelector("#waveLabel");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ca99a);
scene.fog = new THREE.FogExp2(0x9ca99a, 0.012);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 180);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

scene.add(new THREE.HemisphereLight(0xdce9d3, 0x384432, 2.1));
const sun = new THREE.DirectionalLight(0xffedc9, 2.1);
sun.position.set(-25, 45, 18);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(110, 110),
  new THREE.MeshStandardMaterial({ color: 0x53634a, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
scene.add(ground);

const player = { x: 0, z: 0, yaw: 0, pitch: 0, hp: 100, maxHp: 100, apples: 0, frozenUntil: 0 };
const keys = new Set();
const nodeMeshes = new Map();
const monsterMeshes = new Map();
const playerMeshes = new Map();
const structureMeshes = new Map();
const materials = {
  bark: new THREE.MeshStandardMaterial({ color: 0x51402c, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x735637, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x304c36, roughness: 1 }),
  leafOrange: new THREE.MeshStandardMaterial({ color: 0x9d542d, roughness: 1 }),
  leafRed: new THREE.MeshStandardMaterial({ color: 0x783c36, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x87908a, metalness: 0.62, roughness: 0.45 }),
  metalGreen: new THREE.MeshStandardMaterial({ color: 0x477355, metalness: 0.46, roughness: 0.48 }),
  metalBlue: new THREE.MeshStandardMaterial({ color: 0x4d83a4, metalness: 0.52, roughness: 0.38 })
};

let socket;
let started = false;
let playerId = null;
let currentRoom = null;
let gameState = null;
let knownRooms = [];
let selectedBuild = "wall";
let selectedMinerTool = "axe";
let currentSpell = "bolt";
let lastSentAt = 0;
let lastActionAt = 0;
let lastMessageAt = 0;
let messageTimer = 0;
let worldSeed = null;
let heldTool;
let reconnectDelay = 1000;
let reconnectTimer = null;
let connectionTimeout = null;

function showMessage(text) {
  messageBox.textContent = text;
  messageBox.classList.add("visible");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => messageBox.classList.remove("visible"), 2600);
}

function sendNetwork(payload) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function setLobbyControlsEnabled(enabled) {
  createPublicButton.disabled = !enabled;
  createPrivateButton.disabled = !enabled;
  joinPrivateButton.disabled = !enabled;
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = reconnectDelay;
  reconnectDelay = Math.min(reconnectDelay * 2, 10000);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

function playerName() {
  return playerNameInput.value.replace(/[<>]/g, "").trim().slice(0, 20) || "Wanderer";
}

function renderLobbyList() {
  lobbyList.replaceChildren();
  const availableRooms = knownRooms.filter((room) => room.count < room.capacity);
  if (availableRooms.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-lobbies";
    empty.textContent = "No public lobbies yet";
    lobbyList.append(empty);
    return;
  }
  for (const room of availableRooms) {
    const button = document.createElement("button");
    button.className = "lobby-entry";
    button.type = "button";
    button.dataset.code = room.code;
    const name = document.createElement("span");
    name.textContent = `Forest ${room.code}`;
    const count = document.createElement("span");
    count.textContent = `${room.count}/${room.capacity} players`;
    button.append(name, count);
    lobbyList.append(button);
  }
}

function classLabel(role) {
  return role ? role[0].toUpperCase() + role.slice(1) : "Wanderer";
}

function enterRoom(payload) {
  currentRoom = payload.room;
  playerId = payload.playerId;
  const ownPlayer = payload.players.find((member) => member.id === playerId);
  if (ownPlayer) {
    player.x = ownPlayer.x;
    player.z = ownPlayer.z;
    player.yaw = ownPlayer.yaw;
  }
  started = true;
  roomLabel.textContent = currentRoom.isPrivate ? `PRIVATE · ${currentRoom.code}` : `PUBLIC · ${payload.players.length}/8`;
  copyCodeButton.hidden = !currentRoom.isPrivate;
  roomPanel.classList.add("visible");
  startScreen.classList.add("hidden");
  lobbyStatus.textContent = "";
  className.textContent = `${classLabel(ownPlayer?.class)} CLASS`;
  updateHotbar(ownPlayer?.class);
  createHeldTool(ownPlayer?.class);
  showMessage(`${classLabel(ownPlayer?.class)} — click the forest to look around.`);
}

function connect() {
  const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/multiplayer`;
  lobbyStatus.textContent = `Connecting to ${url}…`;
  let connection;
  try {
    connection = new WebSocket(url);
  } catch {
    lobbyStatus.textContent = `Invalid server address: ${url}. Open the game through npm start.`;
    scheduleReconnect();
    return;
  }
  socket = connection;
  setLobbyControlsEnabled(false);
  connection.addEventListener("open", () => {
    if (socket !== connection) return;
    clearTimeout(connectionTimeout);
    connectionTimeout = null;
    reconnectDelay = 1000;
    setLobbyControlsEnabled(true);
    if (currentRoom && started) {
      lobbyStatus.textContent = "Rejoining your lobby…";
      sendNetwork({ type: "join", code: currentRoom.code, name: playerName() });
    } else {
      lobbyStatus.textContent = "Choose a public lobby or create your own.";
    }
  });
  connection.addEventListener("message", (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      lobbyStatus.textContent = "Received an invalid response from the server.";
      return;
    }

    if (payload.type === "rooms") {
      knownRooms = payload.rooms || [];
      renderLobbyList();
    } else if (payload.type === "joined") {
      enterRoom(payload);
    } else if (payload.type === "game") {
      applyGameState(payload);
    } else if (payload.type === "left") {
      currentRoom = null;
      playerId = null;
      gameState = null;
      started = false;
      roomPanel.classList.remove("visible");
      startScreen.classList.remove("hidden");
      lobbyStatus.textContent = "You left the lobby.";
    } else if (payload.type === "error") {
      lobbyStatus.textContent = payload.message;
      if (Date.now() - lastMessageAt > 700) {
        showMessage(payload.message);
        lastMessageAt = Date.now();
      }
    }
  });
  connection.addEventListener("close", () => {
    if (socket !== connection) return;
    clearTimeout(connectionTimeout);
    connectionTimeout = null;
    setLobbyControlsEnabled(false);
    lobbyStatus.textContent = `Can't reach ${url}. Use the page served by npm start (not a static preview); retrying…`;
    if (started) showMessage("Connection lost. Reconnecting to the forest…");
    scheduleReconnect();
  });
  connection.addEventListener("error", () => {
    if (socket === connection) {
      lobbyStatus.textContent = `WebSocket connection failed: ${url}. Check that the Node game server is running on this port.`;
    }
  });
  connectionTimeout = setTimeout(() => {
    if (socket !== connection || connection.readyState !== WebSocket.CONNECTING) return;
    lobbyStatus.textContent = `Connection to ${url} timed out. Check that the Node game server is running on this port. Retrying…`;
    connection.close();
  }, 5000);
}

createPublicButton.addEventListener("click", () => sendNetwork({
  type: "create", visibility: "public", name: playerName()
}));
createPrivateButton.addEventListener("click", () => sendNetwork({
  type: "create", visibility: "private", name: playerName()
}));
joinPrivateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendNetwork({ type: "join", code: inviteCodeInput.value, name: playerName() });
});
lobbyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-code]");
  if (button) sendNetwork({ type: "join", code: button.dataset.code, name: playerName() });
});
leaveButton.addEventListener("click", () => sendNetwork({ type: "leave" }));
copyCodeButton.addEventListener("click", async () => {
  if (!currentRoom?.isPrivate) return;
  try {
    await navigator.clipboard.writeText(currentRoom.code);
    showMessage("Invite code copied.");
  } catch {
    showMessage(`Invite code: ${currentRoom.code}`);
  }
});
inviteCodeInput.addEventListener("input", () => {
  inviteCodeInput.value = inviteCodeInput.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 6);
});

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addTree(node) {
  const group = new THREE.Group();
  const orange = node.variant === "orange";
  const red = node.variant === "red";
  const foliage = orange ? materials.leafOrange : red ? materials.leafRed : materials.leaf;
  const height = 4.2 + (node.id.charCodeAt(node.id.length - 1) % 5) * 0.25;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, height * 0.55, 6), materials.bark);
  trunk.position.y = height * 0.27;
  group.add(trunk);
  for (let i = 0; i < 3; i++) {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.45 - i * 0.18, height * 0.45, 7), foliage);
    crown.position.y = height * (0.46 + i * 0.19);
    group.add(crown);
  }
  group.position.set(node.x, 0, node.z);
  group.userData.node = node;
  group.traverse((child) => {
    if (child.isMesh) child.userData.node = node;
  });
  scene.add(group);
  nodeMeshes.set(node.id, group);
}

function addOre(node) {
  const material = node.variant === "green" ? materials.metalGreen
    : node.variant === "blue" ? materials.metalBlue : materials.metal;
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + i * 0.07, 0), material);
    rock.position.set((i - 1) * 0.5, 0.38 + (i % 2) * 0.26, (i % 2) * 0.25);
    rock.rotation.set(i * 0.4, i * 0.7, i * 0.2);
    group.add(rock);
  }
  group.position.set(node.x, 0, node.z);
  group.userData.node = node;
  group.traverse((child) => {
    if (child.isMesh) child.userData.node = node;
  });
  scene.add(group);
  nodeMeshes.set(node.id, group);
}

function buildForest(state) {
  worldSeed = state.seed;
  const random = seeded(state.seed);
  for (const group of nodeMeshes.values()) scene.remove(group);
  nodeMeshes.clear();
  for (const tree of state.nodes.trees) addTree(tree);
  for (const ore of state.nodes.ores) addOre(ore);

  for (let i = 0; i < 95; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 28 + random() * 24;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 3.8, 6), materials.bark);
    trunk.position.set(x, 1.15, z);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4.8, 7), materials.leaf);
    crown.position.set(x, 3.75, z);
    scene.add(trunk, crown);
  }

  for (let i = 0; i < 260; i++) {
    const x = (random() - 0.5) * 90;
    const z = (random() - 0.5) * 90;
    const pebble = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.035 + random() * 0.055, 0),
      new THREE.MeshStandardMaterial({ color: random() > 0.5 ? 0x839076 : 0x697b5b, roughness: 1 })
    );
    pebble.position.set(x, 0.01, z);
    pebble.rotation.y = random() * Math.PI;
    scene.add(pebble);
  }
}

function makeEnemy(monster) {
  const { type, brightness } = monster;
  const group = new THREE.Group();
  const colors = {
    ground: 0x596a43, flying: 0x736b8c, crawler: 0x665342,
    archer: 0x6c5134, exploder: 0xb35e35, fast: 0x8e4f82, freezer: 0x7bb6c5,
    ogre: 0x596646
  };
  const color = new THREE.Color(colors[type] || 0x596a43);
  if (brightness >= 1) color.lerp(new THREE.Color(0xfaf5e2), (brightness - 1) * 0.45);
  else color.multiplyScalar(brightness);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    emissive: type === "exploder" ? 0x351007 : type === "freezer" ? 0x0b2630 : 0x000000
  });
  if (type === "ogre") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.45, 4, 8), bodyMaterial);
    body.position.set(0, 1.58, 0);
    body.scale.x = 1.35;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 6), bodyMaterial);
    head.position.set(0, 2.82, -0.02);
    group.add(head);
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), bodyMaterial);
      shoulder.position.set(side * 0.9, 2.05, 0);
      group.add(shoulder);
      const tusk = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.48, 5),
        new THREE.MeshStandardMaterial({ color: 0xe7d8af, roughness: 0.8 })
      );
      tusk.position.set(side * 0.27, 2.5, -0.38);
      tusk.rotation.z = side * 0.2;
      group.add(tusk);
    }
    const club = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.8, 0.42), materials.bark);
    club.position.set(1.08, 1.18, -0.12);
    club.rotation.z = -0.16;
    group.add(club);

    const barCanvas = document.createElement("canvas");
    barCanvas.width = 128;
    barCanvas.height = 16;
    const barTexture = new THREE.CanvasTexture(barCanvas);
    const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: barTexture, depthTest: false }));
    bar.position.set(0, 3.5, 0);
    bar.scale.set(1.8, 0.23, 1);
    group.add(bar);
    group.userData.healthBarCanvas = barCanvas;
    group.userData.healthBarTexture = barTexture;
  } else if (type === "flying") {
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.63, 0), bodyMaterial);
    body.position.y = 2.4;
    group.add(body);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.55), bodyMaterial);
      wing.position.set(side * 0.74, 2.4, 0);
      wing.rotation.z = side * 0.16;
      group.add(wing);
    }
  } else if (type === "crawler") {
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.66, 0), bodyMaterial);
    body.position.y = 0.55;
    body.scale.set(1.2, 0.55, 0.9);
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 7, 5), bodyMaterial);
    head.position.set(0, 0.55, -0.58);
    group.add(head);
  } else {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.9, 3, 7), bodyMaterial);
    body.position.y = 0.95;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 8, 6), bodyMaterial);
    head.position.y = 1.75;
    group.add(head);
    if (type === "archer") {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 4, 7, Math.PI), materials.wood);
      bow.position.set(0.48, 1.2, -0.13);
      group.add(bow);
    }
    if (type === "exploder") {
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xff9b36 })
      );
      core.position.set(0, 1.18, -0.32);
      group.add(core);
    }
    if (type === "freezer") {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), materials.metalBlue);
      crystal.position.set(0, 2.2, 0);
      group.add(crystal);
    }
  }
  group.userData.monsterType = type;
  group.userData.id = monster.id;
  return group;
}

function createRemotePlayer(member) {
  const group = new THREE.Group();
  const palette = {
    builder: 0x9a784f,
    fighter: 0x9a4841,
    miner: 0x777b54,
    mage: 0x655a9b,
    engineer: 0x4d8290
  };
  const tunic = new THREE.MeshStandardMaterial({ color: palette[member.class] || 0x6a7057, roughness: 0.86 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.72, 3, 7), tunic);
  body.position.y = 0.94;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshStandardMaterial({ color: 0xc3a17d }));
  head.position.y = 1.66;
  group.add(head);

  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 256;
  labelCanvas.height = 64;
  const labelCtx = labelCanvas.getContext("2d");
  labelCtx.fillStyle = "rgba(10,18,12,0.72)";
  labelCtx.fillRect(0, 4, 256, 56);
  labelCtx.font = "bold 22px Arial";
  labelCtx.textAlign = "center";
  labelCtx.fillStyle = "#f4f0df";
  labelCtx.fillText(`${member.name} · ${classLabel(member.class)}`, 128, 39);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true }));
  label.scale.set(3.2, 0.8, 1);
  label.position.y = 2.35;
  group.add(label);
  scene.add(group);
  return group;
}

function createStructure(structure) {
  const group = new THREE.Group();
  group.position.set(structure.x, 0, structure.z);
  group.rotation.y = Math.PI - structure.yaw;

  if (structure.type === "floor") {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2, 0.18, 2), materials.wood);
    floor.position.y = 0.12;
    group.add(floor);
  } else if (structure.type === "stairs") {
    for (let i = 0; i < 5; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.24, 0.38), materials.wood);
      step.position.set(0, 0.15 + i * 0.28, 0.72 - i * 0.31);
      group.add(step);
    }
  } else if (structure.type === "spikeWall") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 1.7, 0.25), materials.wood);
    wall.position.y = 0.85;
    group.add(wall);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 4), materials.metal);
      spike.position.set(i * 0.38, 1.95, 0);
      spike.rotation.z = Math.PI;
      group.add(spike);
    }
  } else if (structure.type === "wall") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 1.8, 0.25), materials.wood);
    wall.position.y = 0.9;
    group.add(wall);
  } else {
    const upgraded = structure.type === "sentry2";
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.63, 0.55, 8), upgraded ? materials.metalBlue : materials.metal);
    base.position.y = 0.3;
    group.add(base);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, upgraded ? 1.25 : 0.9), materials.metal);
    turret.position.y = 0.78;
    turret.position.z = -0.08;
    group.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 7), materials.bark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.8, -0.8);
    group.add(barrel);
  }
  group.userData.structure = structure;
  scene.add(group);
  return group;
}

function applyGameState(state) {
  gameState = state;
  if (worldSeed !== state.seed) buildForest(state);

  const currentNodeIds = new Set();
  for (const node of [...state.nodes.trees, ...state.nodes.ores]) currentNodeIds.add(node.id);
  for (const [id, mesh] of nodeMeshes) {
    if (!currentNodeIds.has(id)) {
      scene.remove(mesh);
      nodeMeshes.delete(id);
    }
  }
  for (const node of [...state.nodes.trees, ...state.nodes.ores]) {
    if (!nodeMeshes.has(node.id)) {
      if (node.kind === "tree") addTree(node);
      else addOre(node);
    }
  }

  const activeStructures = new Set(state.structures.map((structure) => structure.id));
  for (const structure of state.structures) {
    if (!structureMeshes.has(structure.id)) structureMeshes.set(structure.id, createStructure(structure));
  }
  for (const [id, mesh] of structureMeshes) {
    if (!activeStructures.has(id)) {
      scene.remove(mesh);
      structureMeshes.delete(id);
    }
  }

  const activeMonsters = new Set(state.monsters.map((monster) => monster.id));
  for (const monster of state.monsters) {
    let mesh = monsterMeshes.get(monster.id);
    if (!mesh) {
      mesh = makeEnemy(monster);
      scene.add(mesh);
      monsterMeshes.set(monster.id, mesh);
    }
    mesh.userData.id = monster.id;
    mesh.position.x = monster.x;
    mesh.position.z = monster.z;
    const monsterScale = monster.type === "ogre" ? 1.5 : 1;
    const barCanvas = mesh.userData.healthBarCanvas;
    if (barCanvas) {
      const barContext = barCanvas.getContext("2d");
      barContext.clearRect(0, 0, barCanvas.width, barCanvas.height);
      barContext.fillStyle = "rgba(12,15,12,0.9)";
      barContext.fillRect(0, 0, 128, 16);
      barContext.fillStyle = "#d75d49";
      barContext.fillRect(4, 4, 120 * Math.max(0, monster.hp / monster.maxHp), 8);
      mesh.userData.healthBarTexture.needsUpdate = true;
    }
    if (monster.type === "flying") mesh.position.y = 0.2 + Math.sin(performance.now() * 0.003 + monster.id.length) * 0.2;
    else mesh.position.y = 0;
    if (monster.fuseAt) {
      const remaining = Math.max(0, (monster.fuseAt - Date.now()) / 1500);
      mesh.scale.setScalar(monsterScale * (1 + (1 - remaining) * 0.24));
    } else {
      mesh.scale.setScalar(monsterScale);
    }
  }
  for (const [id, mesh] of monsterMeshes) {
    if (!activeMonsters.has(id)) {
      scene.remove(mesh);
      monsterMeshes.delete(id);
    }
  }

  const activePlayers = new Set();
  for (const member of state.players) {
    if (member.id === playerId) {
      player.hp = member.hp;
      player.maxHp = member.maxHp;
      player.apples = member.apples;
      player.frozenUntil = member.frozenUntil;
      continue;
    }
    activePlayers.add(member.id);
    let mesh = playerMeshes.get(member.id);
    if (!mesh) {
      mesh = createRemotePlayer(member);
      playerMeshes.set(member.id, mesh);
    }
    mesh.position.set(member.x, member.hp > 0 ? 0 : -20, member.z);
    mesh.rotation.y = Math.PI - member.yaw;
  }
  for (const [id, mesh] of playerMeshes) {
    if (!activePlayers.has(id)) {
      scene.remove(mesh);
      playerMeshes.delete(id);
    }
  }

  renderHud(state);
}

function renderHud(state) {
  const self = state.players.find((member) => member.id === playerId);
  if (!self) return;
  const healthRatio = Math.max(0, Math.min(1, self.hp / self.maxHp));
  healthFill.style.width = `${healthRatio * 100}%`;
  healthFill.classList.toggle("low", healthRatio < 0.3);
  healthText.textContent = `${Math.ceil(self.hp)} / ${self.maxHp}`;
  woodCount.textContent = state.wood;
  metalCount.textContent = state.metal;
  appleCount.textContent = self.apples;
  waveLabel.innerHTML = `NIGHT ${state.wave} <span>${String(Math.floor(state.survivalSeconds / 60)).padStart(2, "0")}:${String(state.survivalSeconds % 60).padStart(2, "0")}</span>`;
  if (currentRoom && !currentRoom.isPrivate) roomLabel.textContent = `PUBLIC · ${state.players.length}/8`;

  partyRoster.replaceChildren();
  for (const member of state.players) {
    const row = document.createElement("div");
    row.className = "party-member";
    const role = document.createElement("span");
    role.className = `role-dot ${member.class}`;
    const name = document.createElement("span");
    name.textContent = member.id === playerId ? `${member.name} (you)` : member.name;
    const health = document.createElement("span");
    health.className = "party-health";
    health.textContent = `${Math.ceil(member.hp)} ♥`;
    row.append(role, name, health);
    partyRoster.append(row);
  }
}

function createHeldTool(role) {
  if (heldTool) camera.remove(heldTool);
  heldTool = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.65, 0.09), materials.bark);
  handle.position.set(0, -0.2, 0);
  heldTool.add(handle);

  if (role === "fighter") {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.055), materials.metal);
    blade.position.set(0, 0.36, 0);
    heldTool.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.1), materials.wood);
    guard.position.set(0, 0, 0);
    heldTool.add(guard);
  } else if (role === "miner") {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.13), materials.metal);
    head.position.set(0, 0.34, 0);
    heldTool.add(head);
  } else if (role === "mage") {
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 1), new THREE.MeshBasicMaterial({ color: 0x9fbaff }));
    orb.position.set(0, 0.22, 0);
    heldTool.add(orb);
  } else if (role === "builder") {
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.17, 0.15), materials.wood);
    hammer.position.set(0, 0.34, 0);
    heldTool.add(hammer);
  } else {
    const wrench = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 4, 7, Math.PI), materials.metal);
    wrench.position.set(0, 0.29, 0);
    heldTool.add(wrench);
  }
  heldTool.position.set(0.48, -0.48, -0.85);
  heldTool.rotation.x = -0.18;
  camera.add(heldTool);
  scene.add(camera);
}

const classActions = {
  builder: [
    ["1", "Wall", "wall"], ["2", "Floor", "floor"], ["3", "Stairs", "stairs"], ["4", "Spike wall", "spikeWall"]
  ],
  engineer: [
    ["1", "Sentry · 20 wood / 10 metal", "sentry"], ["2", "Sentry II · 35 wood / 25 metal", "sentry2"]
  ],
  fighter: [
    ["1", "Craft iron sword · 15 metal", "iron"],
    ["2", "Craft ember sword · 35 metal", "ember"],
    ["3", "Craft storm sword · 60 metal", "storm"],
    ["Q", "Switch crafted sword", "switch"]
  ],
  mage: [
    ["1", "Quick bolt · attack", "bolt"], ["2", "Arcane burst · attack", "burst"],
    ["3", "Ward · defence", "ward"], ["4", "Aegis · defence", "aegis"],
    ["5", "Mend · heal", "mend"], ["6", "Renewal · heal", "renewal"]
  ],
  miner: [
    ["CLICK", "Mine a node / fight", "mine"],
    ["X", "Switch axe / pickaxe", "tool"],
    ["F", "Eat an apple", "eat"], ["G", "Give apple to nearest ally", "give"]
  ]
};

function updateHotbar(role) {
  hotbar.replaceChildren();
  for (const [key, label, action] of classActions[role] || []) {
    const button = document.createElement("button");
    button.className = "hotbar-item";
    button.type = "button";
    const keyElement = document.createElement("kbd");
    keyElement.textContent = key;
    const text = document.createElement("span");
    text.textContent = label;
    button.append(keyElement, text);
    button.dataset.action = action;
    button.addEventListener("click", () => useHotbarAction(action));
    hotbar.append(button);
  }
  const roleTips = {
    builder: "Select a structure with 1–4, then click to place it. Walls, floors, and stairs cost 10 wood; spike walls cost 20.",
    fighter: "Click to attack. Craft swords with 1–3, then cycle your crafted swords with Q.",
    miner: "Click trees and ore to harvest. Tree and ore colors show their yield. F eats an apple; G shares one.",
    mage: "Press 1–6 to cast attack, defence, and healing spells. The stronger versions have longer cooldowns.",
    engineer: "Choose a sentry with 1–2, then click to place it. Sentries automatically attack nearby monsters."
  };
  toolHint.textContent = roleTips[role] || "Survive together.";
}

function useHotbarAction(action) {
  const role = gameState?.players.find((member) => member.id === playerId)?.class;
  if (role === "builder" || role === "engineer") {
    selectedBuild = action;
    showMessage(`${classLabel(role)} selected: ${action}`);
  } else if (role === "fighter") {
    if (action === "switch") sendNetwork({ type: "switchSword" });
    else sendNetwork({ type: "craftSword", sword: action });
  } else if (role === "mage") {
    currentSpell = action;
    castSpell(action);
  } else if (role === "miner") {
    if (action === "tool") {
      selectedMinerTool = selectedMinerTool === "axe" ? "pickaxe" : "axe";
      showMessage(`Equipped ${selectedMinerTool}.`);
    } else if (action === "eat") sendNetwork({ type: "eatApple" });
    else if (action === "give") giveApple();
  }
}

function getTarget() {
  const raycaster = new THREE.Raycaster();
  raycaster.far = 28;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const targets = [...nodeMeshes.values(), ...monsterMeshes.values()];
  const hit = raycaster.intersectObjects(targets, true)[0];
  if (!hit) return null;
  let object = hit.object;
  while (object && !object.userData.node && !object.userData.monsterType) object = object.parent;
  if (!object) return null;
  return {
    node: object.userData.node || null,
    monsterId: object.userData.id || null,
    distance: hit.distance
  };
}

function targetMonsterId() {
  const hit = getTarget();
  if (hit?.monsterId) return hit.monsterId;
  const candidates = gameState?.monsters || [];
  let best = null;
  for (const monster of candidates) {
    const dx = monster.x - player.x;
    const dz = monster.z - player.z;
    const length = Math.hypot(dx, dz) || 1;
    const facing = (Math.sin(player.yaw) * dx + Math.cos(player.yaw) * dz) / length;
    if (facing > 0.82 && length < 18 && (!best || length < best.distance)) best = { id: monster.id, distance: length };
  }
  return best?.id || null;
}

function castSpell(spell) {
  const targetId = ["bolt", "burst"].includes(spell) ? targetMonsterId()
    : ["mend", "renewal"].includes(spell) ? nearestAlly()?.id : undefined;
  sendNetwork({ type: "spell", spell, targetId });
}

function nearestAlly() {
  return (gameState?.players || [])
    .filter((member) => member.id !== playerId && member.hp < member.maxHp)
    .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
}

function giveApple() {
  const ally = (gameState?.players || [])
    .filter((member) => member.id !== playerId)
    .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
  if (ally) sendNetwork({ type: "giveApple", targetId: ally.id });
  else showMessage("No one is close enough to give an apple to.");
}

function performClick() {
  if (!started || !gameState) return;
  const role = gameState.players.find((member) => member.id === playerId)?.class;
  const hit = getTarget();
  if ((role === "builder" || role === "engineer")) {
    sendNetwork({ type: "build", structure: selectedBuild, x: player.x, z: player.z, yaw: player.yaw });
    return;
  }
  if (role === "miner" && hit?.node) {
    sendNetwork({ type: "harvest", kind: hit.node.kind, nodeId: hit.node.id, tool: selectedMinerTool });
    return;
  }
  const monsterId = hit?.monsterId || targetMonsterId();
  if (role === "mage") castSpell(currentSpell);
  else if (monsterId) sendNetwork({ type: "attack", targetId: monsterId });
}

function updateTargetPrompt() {
  if (!started || !gameState) {
    targetPrompt.textContent = "";
    return;
  }
  const role = gameState.players.find((member) => member.id === playerId)?.class;
  const hit = getTarget();
  if (role === "miner" && hit?.node) {
    const node = hit.node;
    const variantNames = {
      normal: "normal yield", orange: "rich wood", red: "abundant wood",
      green: "rich metal", blue: "abundant metal"
    };
    targetPrompt.textContent = `${node.kind === "tree" ? "FELL TREE" : "MINE ORE"} · ${variantNames[node.variant]}`;
  } else if (hit?.monsterId) {
    targetPrompt.textContent = "ATTACK MONSTER";
  } else if (role === "builder" || role === "engineer") {
    targetPrompt.textContent = `CLICK TO PLACE ${selectedBuild.toUpperCase()}`;
  } else {
    targetPrompt.textContent = "";
  }
}

function setSelectedAction(key) {
  const role = gameState?.players.find((member) => member.id === playerId)?.class;
  const action = (classActions[role] || []).find((item) => item[0] === key)?.[2];
  if (action) useHotbarAction(action);
}

function updateMovement(dt) {
  if (!started) return;
  const forward = Number(keys.has("w") || keys.has("arrowup")) - Number(keys.has("s") || keys.has("arrowdown"));
  const strafe = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
  const isFrozen = player.frozenUntil > Date.now();
  if (isFrozen || (!forward && !strafe)) return;
  const magnitude = Math.hypot(forward, strafe) || 1;
  const speed = keys.has("shift") ? 8 : 5;
  const dx = (Math.sin(player.yaw) * forward - Math.cos(player.yaw) * strafe) / magnitude * speed * dt;
  const dz = (Math.cos(player.yaw) * forward + Math.sin(player.yaw) * strafe) / magnitude * speed * dt;
  let x = THREE.MathUtils.clamp(player.x + dx, -48, 48);
  let z = THREE.MathUtils.clamp(player.z + dz, -48, 48);

  for (const node of nodeMeshes.values()) {
    const data = node.userData.node;
    if (data.kind !== "tree") continue;
    if (Math.hypot(x - data.x, z - data.z) < 0.72) {
      x = player.x;
      z = player.z;
      break;
    }
  }
  player.x = x;
  player.z = z;
}

function updateCamera(now) {
  camera.position.set(player.x, 1.68 + (keys.has("w") || keys.has("s") ? Math.sin(now * 0.012) * 0.025 : 0), player.z);
  camera.rotation.set(player.pitch, player.yaw + Math.PI, 0, "YXZ");
  if (heldTool) {
    heldTool.rotation.z = Math.sin(now * 0.007) * (keys.has("w") || keys.has("s") ? 0.035 : 0.008);
  }
}

function onMouseClick() {
  if (!started) return;
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
    return;
  }
  if (Date.now() - lastActionAt < 120) return;
  lastActionAt = Date.now();
  performClick();
}

canvas.addEventListener("click", onMouseClick);
window.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas || !started) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch - event.movementY * 0.0018, -1.35, 1.35);
});
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if (event.repeat || !started) return;
  if (/^[1-6]$/.test(key)) setSelectedAction(key);
  else if (key === "q" && gameState?.players.find((member) => member.id === playerId)?.class === "fighter") {
    sendNetwork({ type: "switchSword" });
  } else if (key === "x" && gameState?.players.find((member) => member.id === playerId)?.class === "miner") {
    selectedMinerTool = selectedMinerTool === "axe" ? "pickaxe" : "axe";
    showMessage(`Equipped ${selectedMinerTool}.`);
  } else if (key === "f") {
    sendNetwork({ type: "eatApple" });
  } else if (key === "g") {
    giveApple();
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - (animate.lastTime || now)) / 1000, 0.05);
  animate.lastTime = now;
  updateMovement(dt);
  updateCamera(now);
  updateTargetPrompt();
  if (started && now - lastSentAt > 75) {
    sendNetwork({ type: "state", x: player.x, z: player.z, yaw: player.yaw });
    lastSentAt = now;
  }
  if (player.frozenUntil > Date.now()) {
    canvas.classList.add("frozen");
  } else {
    canvas.classList.remove("frozen");
  }
  renderer.render(scene, camera);
}

setLobbyControlsEnabled(false);
connect();
requestAnimationFrame(animate);
