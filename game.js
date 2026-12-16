import * as THREE from "three";

const canvas = document.querySelector("#game");
const startScreen = document.querySelector("#startScreen");
const playerNameInput = document.querySelector("#playerName");
const createPublicButton = document.querySelector("#createPublicButton");
const createPrivateButton = document.querySelector("#createPrivateButton");
const createSoloButton = document.querySelector("#createSoloButton");
const soloClassSelect = document.querySelector("#soloClass");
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
const mushroomHealth = document.querySelector("#mushroomHealth");
const mushroomFill = document.querySelector("#mushroomFill");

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

function makeTexture(draw, repeatX = 1, repeatY = 1, size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function makeBarkTexture() {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = "#59432d";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 145; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const width = 2 + (i % 8) * 1.5;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(25,18,12,0.42)" : "rgba(193,151,98,0.22)";
      ctx.lineWidth = i % 7 === 0 ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + width, y + 18, x - width, y + 36, x + width * 0.4, y + 62);
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const x = (i * 89 + 22) % size;
      const y = (i * 57 + 31) % size;
      ctx.strokeStyle = "rgba(32,23,15,0.58)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + i % 4, 10 + i % 5, 0.1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 1, 2);
}

function makeWoodTexture() {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = "#80603b";
    ctx.fillRect(0, 0, size, size);
    const plankHeight = size / 4;
    for (let plank = 0; plank < 4; plank++) {
      const top = plank * plankHeight;
      ctx.fillStyle = plank % 2 ? "#765735" : "#896944";
      ctx.fillRect(0, top, size, plankHeight);
      ctx.strokeStyle = "rgba(34,24,15,0.7)";
      ctx.lineWidth = 3;
      ctx.strokeRect(0, top, size, plankHeight);
      for (let grain = 0; grain < 24; grain++) {
        const y = top + 5 + ((grain * 19) % (plankHeight - 8));
        ctx.strokeStyle = grain % 3 === 0 ? "rgba(39,26,15,0.23)" : "rgba(219,180,123,0.2)";
        ctx.lineWidth = grain % 5 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(4, y);
        ctx.bezierCurveTo(size * 0.28, y - 4, size * 0.7, y + 5, size - 4, y + (grain % 2 ? 2 : -2));
        ctx.stroke();
      }
      for (const x of [12, size - 12]) {
        ctx.fillStyle = "#38291b";
        ctx.beginPath();
        ctx.arc(x, top + plankHeight / 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 2, 1);
}

function makeFoliageTexture(base, highlight) {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      const x = (i * 97) % size;
      const y = (i * 151) % size;
      ctx.fillStyle = i % 4 === 0 ? "rgba(15,35,20,0.3)" : highlight;
      ctx.globalAlpha = i % 4 === 0 ? 0.6 : 0.4 + (i % 5) * 0.1;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + i % 5, 6 + i % 7, (i % 12) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

function makeMetalTexture() {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = "#87908a";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 110; i++) {
      const x = (i * 61) % size;
      const y = (i * 113) % size;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(34,42,39,0.34)" : "rgba(231,237,226,0.25)";
      ctx.lineWidth = i % 6 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4 + i % 22, y + (i % 5) - 2);
      ctx.stroke();
    }
    for (let i = 0; i < 35; i++) {
      ctx.fillStyle = "rgba(48,58,51,0.28)";
      ctx.beginPath();
      ctx.arc((i * 83) % size, (i * 127) % size, 1 + i % 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 2, 2);
}

function makeFabricTexture() {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = "#b8b2a4";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 4) {
      ctx.strokeStyle = i % 8 === 0 ? "rgba(35,31,27,0.12)" : "rgba(255,250,234,0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = i % 2 ? "rgba(39,34,29,0.13)" : "rgba(255,249,230,0.12)";
      ctx.fillRect((i * 53) % size, (i * 97) % size, 2, 2);
    }
  });
}

function makeCreatureTexture() {
  return makeTexture((ctx, size) => {
    ctx.fillStyle = "#aaa899";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 120; i++) {
      const x = (i * 71) % size;
      const y = (i * 131) % size;
      ctx.fillStyle = i % 3 === 0 ? "rgba(37,34,29,0.3)" : "rgba(235,226,194,0.24)";
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + i % 5, 3 + i % 4, (i % 7) * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(37,34,29,0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 5 + i % 4, 0.2, Math.PI * 1.2);
      ctx.stroke();
    }
  });
}

const groundTexture = makeTexture((ctx, size) => {
  ctx.fillStyle = "#66724e";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 67) % size;
    const y = (i * 139) % size;
    const color = i % 5 === 0 ? "rgba(36,47,30,0.5)"
      : i % 3 === 0 ? "rgba(186,174,119,0.36)" : "rgba(114,137,83,0.5)";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + i % 3, 2 + i % 5, (i % 9) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = (i * 47 + 13) % size;
    const y = (i * 89 + 29) % size;
    ctx.strokeStyle = "rgba(173,184,126,0.52)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2, y - 5 - i % 7);
    ctx.stroke();
  }
}, 12, 12, 512);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(110, 110),
  new THREE.MeshStandardMaterial({ map: groundTexture, color: 0xc3cfb1, roughness: 1 })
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
const barkTexture = makeBarkTexture();
const woodTexture = makeWoodTexture();
const leafTexture = makeFoliageTexture("#304c36", "rgba(142,169,94,0.75)");
const leafOrangeTexture = makeFoliageTexture("#9d542d", "rgba(226,166,76,0.78)");
const leafRedTexture = makeFoliageTexture("#783c36", "rgba(194,97,69,0.72)");
const metalTexture = makeMetalTexture();
const fabricTexture = makeFabricTexture();
const creatureTexture = makeCreatureTexture();
const materials = {
  bark: new THREE.MeshStandardMaterial({ map: barkTexture, color: 0xd3c5af, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ map: woodTexture, color: 0xd8c4a4, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ map: leafTexture, color: 0xd8e2c8, roughness: 1 }),
  leafOrange: new THREE.MeshStandardMaterial({ map: leafOrangeTexture, color: 0xe7d5b9, roughness: 1 }),
  leafRed: new THREE.MeshStandardMaterial({ map: leafRedTexture, color: 0xe5cfbd, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ map: metalTexture, color: 0xe0e2d9, metalness: 0.62, roughness: 0.45 }),
  metalGreen: new THREE.MeshStandardMaterial({ map: metalTexture, color: 0x71947a, metalness: 0.46, roughness: 0.48 }),
  metalBlue: new THREE.MeshStandardMaterial({ map: metalTexture, color: 0x789db5, metalness: 0.52, roughness: 0.38 })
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
let placementPreview = null;
let placementPreviewType = null;
let mushroomMesh = null;
let previousMushroomHealth = null;
let lastSentAt = 0;
let lastActionAt = 0;
let lastMessageAt = 0;
let messageTimer = 0;
let worldSeed = null;
let heldTool;
let toolActionStartedAt = 0;
let toolActionType = "";
let swordSwingCooldownUntil = 0;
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
  createSoloButton.disabled = !enabled;
  soloClassSelect.disabled = !enabled;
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
    selectedMinerTool = ownPlayer.minerTool || "axe";
  }
  started = true;
  roomLabel.textContent = currentRoom.solo ? `SOLO · ${classLabel(ownPlayer?.class).toUpperCase()}`
    : currentRoom.isPrivate ? `PRIVATE · ${currentRoom.code}` : `PUBLIC · ${payload.players.length}/8`;
  copyCodeButton.hidden = !currentRoom.isPrivate || currentRoom.solo;
  roomPanel.classList.add("visible");
  startScreen.classList.add("hidden");
  lobbyStatus.textContent = "";
  className.textContent = `${classLabel(ownPlayer?.class)} CLASS`;
  selectedBuild = ownPlayer?.class === "engineer" ? "sentry" : "wall";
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
    } else if (payload.type === "gameOver") {
      currentRoom = null;
      playerId = null;
      gameState = null;
      started = false;
      roomPanel.classList.remove("visible");
      startScreen.classList.remove("hidden");
      lobbyStatus.textContent = payload.message;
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
createSoloButton.addEventListener("click", () => sendNetwork({
  type: "create", visibility: "solo", class: soloClassSelect.value, name: playerName()
}));
createPrivateButton.addEventListener("click", () => {
  const code = inviteCodeInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(code)) {
    lobbyStatus.textContent = "Choose exactly three letters or numbers for the private lobby code.";
    inviteCodeInput.focus();
    return;
  }
  sendNetwork({ type: "create", visibility: "private", code, name: playerName() });
});
joinPrivateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = inviteCodeInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(code)) {
    lobbyStatus.textContent = "Enter the three-letter or number code for the private lobby.";
    inviteCodeInput.focus();
    return;
  }
  sendNetwork({ type: "join", code, name: playerName() });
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
  inviteCodeInput.value = inviteCodeInput.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 3);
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
  for (const side of [-1, 1]) {
    for (let branchIndex = 0; branchIndex < 2; branchIndex++) {
      const branchLength = 1.05 - branchIndex * 0.18;
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.11, branchLength, 5),
        materials.bark
      );
      branch.position.set(side * (0.32 + branchIndex * 0.08), height * (0.27 + branchIndex * 0.09), 0);
      branch.rotation.z = side * -0.9;
      group.add(branch);
    }
  }
  for (let i = 0; i < 3; i++) {
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.45 - i * 0.18, height * 0.45, 7), foliage);
    crown.position.y = height * (0.46 + i * 0.19);
    group.add(crown);
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7 + (node.x * 0.13);
    const cluster = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.1, 1),
      foliage
    );
    cluster.position.set(Math.cos(angle) * (0.62 + (i % 2) * 0.16), height * (0.48 + (i % 3) * 0.13), Math.sin(angle) * (0.62 + (i % 2) * 0.16));
    cluster.scale.set(1, 0.78, 1);
    group.add(cluster);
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

  for (let i = 0; i < 45; i++) {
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

  for (let i = 0; i < 70; i++) {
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
    map: creatureTexture,
    color,
    roughness: 0.86,
    emissive: type === "exploder" ? 0x351007 : type === "freezer" ? 0x0b2630 : 0x000000
  });
  const faceMaterials = {
    socket: new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.9 }),
    eye: new THREE.MeshStandardMaterial({
      color: type === "freezer" ? 0xaaf2ff : type === "exploder" ? 0xffb94d : 0xe9c889,
      emissive: type === "freezer" ? 0x38a9c5 : type === "exploder" ? 0xb85012 : 0x533816,
      roughness: 0.35
    }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x221713, roughness: 1 }),
    tooth: new THREE.MeshStandardMaterial({ color: 0xe4d8bd, roughness: 0.8 })
  };
  function addFace(centerY, centerZ, radius) {
    const front = centerZ - radius * 0.9;
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.25, 8, 6), faceMaterials.socket);
      socket.position.set(side * radius * 0.38, centerY + radius * 0.12, front);
      group.add(socket);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.12, 8, 6), faceMaterials.eye);
      eye.position.set(side * radius * 0.38, centerY + radius * 0.12, front - radius * 0.16);
      group.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.48, radius * 0.12, radius * 0.15), bodyMaterial);
      brow.position.set(side * radius * 0.38, centerY + radius * 0.36, front - radius * 0.02);
      brow.rotation.z = side * 0.12;
      group.add(brow);
      if (type === "ogre" || type === "ground") {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.1, radius * 0.3, 5), faceMaterials.tooth);
        fang.position.set(side * radius * 0.2, centerY - radius * 0.29, front - radius * 0.18);
        fang.rotation.z = Math.PI;
        group.add(fang);
      }
    }
    const nose = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.14, 0), bodyMaterial);
    nose.position.set(0, centerY - radius * 0.06, front - radius * 0.18);
    group.add(nose);
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 0.48, radius * 0.12, radius * 0.09),
      faceMaterials.mouth
    );
    mouth.position.set(0, centerY - radius * 0.38, front - radius * 0.12);
    group.add(mouth);
  }
  if (type === "ogre") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.45, 4, 8), bodyMaterial);
    body.position.set(0, 1.58, 0);
    body.scale.x = 1.35;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 6), bodyMaterial);
    head.position.set(0, 2.82, -0.02);
    group.add(head);
    addFace(2.82, -0.02, 0.52);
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
    addFace(2.4, 0, 0.52);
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
    addFace(0.55, -0.58, 0.25);
  } else {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.9, 3, 7), bodyMaterial);
    body.position.y = 0.95;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 8, 6), bodyMaterial);
    head.position.y = 1.75;
    group.add(head);
    addFace(1.75, 0, 0.31);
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
  const role = member.class;
  const tunic = new THREE.MeshStandardMaterial({ map: fabricTexture, color: palette[role] || 0x6a7057, roughness: 0.88 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc3a17d, roughness: 0.92 });
  const darkLeather = new THREE.MeshStandardMaterial({ map: barkTexture, color: 0x51402c, roughness: 0.95 });
  const armor = new THREE.MeshStandardMaterial({ color: role === "fighter" ? 0x8c918b : 0x65706b, metalness: 0.55, roughness: 0.5 });
  const accent = new THREE.MeshStandardMaterial({
    color: role === "mage" ? 0xbca3ed : role === "engineer" ? 0x7dc4c8 : role === "builder" ? 0xd4ad6a : 0xc7c6a2,
    emissive: role === "mage" ? 0x332454 : role === "engineer" ? 0x12363a : 0x000000,
    roughness: 0.55
  });
  const box = (width, height, depth, material, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const sphere = (radius, material, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 9, 7), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const faceShadow = new THREE.MeshStandardMaterial({ color: 0x392c24, roughness: 0.9 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0xe9dfca, roughness: 0.4 });
  const pupils = new THREE.MeshStandardMaterial({ color: 0x29251f, roughness: 0.4 });

  if (role === "mage") {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.56, 1.42, 9), tunic);
    robe.position.y = 0.86;
    group.add(robe);
    box(0.55, 0.1, 0.58, accent, 0, 0.6, -0.02);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.58, 8), tunic);
    hood.position.set(0, 1.95, 0.28);
    group.add(hood);
    const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 7), tunic);
    hoodBack.position.set(0, 1.69, 0.1);
    group.add(hoodBack);
    box(0.08, 0.55, 0.08, darkLeather, 0.62, 0.72, -0.05);
    sphere(0.16, accent, 0.62, 1.08, -0.05);
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.46, 3, 6), tunic);
      sleeve.position.set(side * 0.42, 1.03, 0);
      sleeve.rotation.z = side * -0.35;
      group.add(sleeve);
    }
  } else {
    const torsoWidth = role === "fighter" || role === "engineer" ? 0.82 : 0.64;
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(role === "fighter" ? 0.4 : 0.32, role === "miner" ? 0.68 : 0.76, 3, 8),
      tunic
    );
    torso.scale.x = torsoWidth / 0.64;
    torso.position.y = 0.98;
    group.add(torso);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.48, 3, 6), role === "fighter" ? armor : tunic);
      arm.position.set(side * (torsoWidth * 0.65), 0.97, 0);
      arm.rotation.z = side * -0.12;
      group.add(arm);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.38, 3, 6), darkLeather);
      leg.position.set(side * 0.18, 0.32, 0);
      group.add(leg);

      if (role === "fighter") {
        const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), armor);
        shoulder.position.set(side * 0.48, 1.36, 0);
        group.add(shoulder);
      }
    }

    if (role === "builder") {
      box(0.52, 0.68, 0.12, darkLeather, 0, 0.91, -0.34);
      box(0.15, 0.48, 0.08, accent, -0.11, 0.92, -0.42);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), accent);
      helmet.position.y = 1.87;
      group.add(helmet);
      box(0.68, 0.08, 0.46, accent, 0, 1.78, 0);
      box(0.64, 0.1, 0.08, darkLeather, 0, 0.58, -0.02);
    } else if (role === "fighter") {
      const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), armor);
      plate.scale.set(1.05, 0.78, 0.45);
      plate.position.set(0, 1.08, -0.22);
      group.add(plate);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 6), armor);
      helmet.position.y = 1.8;
      helmet.scale.y = 0.62;
      group.add(helmet);
      box(0.42, 0.1, 0.08, darkLeather, 0, 1.62, -0.28);
      box(0.08, 0.7, 0.14, materials.bark, -0.58, 0.9, 0.06);
    } else if (role === "miner") {
      box(0.52, 0.66, 0.3, darkLeather, 0, 0.95, 0.35);
      box(0.18, 0.18, 0.18, accent, 0, 1.1, 0.52);
      box(0.68, 0.08, 0.08, darkLeather, 0, 0.62, -0.03);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.29, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), armor);
      helmet.position.y = 1.71;
      group.add(helmet);
      sphere(0.075, accent, 0, 1.78, -0.27);
    } else if (role === "engineer") {
      box(0.62, 0.76, 0.38, darkLeather, 0, 1.04, 0.38);
      for (const side of [-1, 1]) {
        const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.52, 7), armor);
        canister.position.set(side * 0.24, 1.2, 0.58);
        group.add(canister);
      }
      box(0.52, 0.22, 0.1, armor, 0, 0.72, -0.32);
      const goggles = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 5, 10), accent);
      goggles.position.set(0, 1.7, -0.23);
      group.add(goggles);
    }

    if (role === "builder" || role === "miner") {
      box(0.5, 0.1, 0.46, darkLeather, 0, 1.56, -0.02);
    }
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 9, 7), skin);
  head.position.y = 1.68;
  group.add(head);
  for (const side of [-1, 1]) {
    sphere(0.055, faceShadow, side * 0.09, 1.72, -0.2);
    sphere(0.035, eyes, side * 0.09, 1.72, -0.24);
    sphere(0.02, pupils, side * 0.09, 1.72, -0.267);
  }
  sphere(0.035, skin, 0, 1.65, -0.255);
  box(0.12, 0.025, 0.02, faceShadow, 0, 1.59, -0.24);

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
  group.position.set(structure.x, structure.y || 0, structure.z);
  group.rotation.y = Math.PI - structure.yaw;

  if (structure.type === "floor") {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.24, 4), materials.wood);
    floor.position.y = 0.15;
    group.add(floor);
  } else if (structure.type === "stairs") {
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 0.75), materials.wood);
      step.position.set(0, 0.18 + i * 0.43, 1.8 - i * 0.65);
      group.add(step);
    }
  } else if (structure.type === "spikeWall") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3.2, 0.42), materials.wood);
    wall.position.y = 1.6;
    group.add(wall);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.9, 5), materials.metal);
      spike.position.set(i * 0.72, 3.48, 0);
      spike.rotation.z = Math.PI;
      group.add(spike);
    }
  } else if (structure.type === "wall") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3.2, 0.42), materials.wood);
    wall.position.y = 1.6;
    group.add(wall);
  } else {
    const upgraded = structure.type === "sentry2";
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1, 0.65, 8), upgraded ? materials.metalBlue : materials.metal);
    base.position.y = 0.3;
    group.add(base);
    const mastHeight = upgraded ? 1.8 : 1.55;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, mastHeight, 8), materials.metal);
    mast.position.y = 0.62 + mastHeight / 2;
    group.add(mast);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(upgraded ? 1.5 : 1.2, upgraded ? 1.05 : 0.85, upgraded ? 1.8 : 1.4), materials.metal);
    turret.position.y = upgraded ? 2.55 : 2.25;
    turret.position.z = -0.08;
    group.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.4, 7), materials.bark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, turret.position.y, -1.05);
    group.add(barrel);
  }
  group.userData.structure = structure;
  const barCanvas = document.createElement("canvas");
  barCanvas.width = 64;
  barCanvas.height = 10;
  const healthTexture = new THREE.CanvasTexture(barCanvas);
  const healthBar = new THREE.Sprite(new THREE.SpriteMaterial({
    map: healthTexture,
    transparent: true,
    depthTest: false
  }));
  healthBar.position.y = structure.type === "sentry2" ? 4 : structure.type.startsWith("sentry") ? 3.2 : 3.7;
  healthBar.scale.set(1.7, 0.26, 1);
  healthBar.visible = false;
  group.add(healthBar);
  group.userData.healthBarCanvas = barCanvas;
  group.userData.healthTexture = healthTexture;
  group.userData.healthBar = healthBar;
  scene.add(group);
  return group;
}

function createMushroom() {
  const group = new THREE.Group();
  const stemMaterial = new THREE.MeshStandardMaterial({ map: fabricTexture, color: 0xe7d8b8, roughness: 0.92 });
  const capMaterial = new THREE.MeshStandardMaterial({
    color: 0xb94f50,
    roughness: 0.72,
    emissive: 0x240707
  });
  const spotMaterial = new THREE.MeshStandardMaterial({ color: 0xf0dfbb, roughness: 0.85 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.02, 2.7, 14), stemMaterial);
  stem.position.y = 1.35;
  group.add(stem);
  const capRadius = 2.75;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(capRadius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    capMaterial
  );
  cap.position.y = 2.65;
  group.add(cap);
  const underside = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.2, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xdfc9a1, roughness: 0.9 })
  );
  underside.rotation.x = Math.PI / 2;
  underside.position.y = 2.62;
  group.add(underside);

  const spots = [[0, 0], [-1.25, -0.45], [1.32, -0.35], [-1.62, 0.7], [1.55, 0.8], [-0.5, 1.6], [0.55, -1.65]];
  for (const [x, z] of spots) {
    const radius = Math.hypot(x, z);
    const y = 2.65 + Math.sqrt(capRadius * capRadius - radius * radius);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.25, 9, 6), spotMaterial);
    spot.position.set(x, y, z);
    spot.scale.y = 0.34;
    group.add(spot);
  }

  const groundRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.8, 0.055, 5, 36),
    new THREE.MeshBasicMaterial({ color: 0xb7d39a, transparent: true, opacity: 0.45 })
  );
  groundRing.rotation.x = Math.PI / 2;
  groundRing.position.y = 0.035;
  group.add(groundRing);

  const barCanvas = document.createElement("canvas");
  barCanvas.width = 192;
  barCanvas.height = 18;
  const healthTexture = new THREE.CanvasTexture(barCanvas);
  const healthBar = new THREE.Sprite(new THREE.SpriteMaterial({ map: healthTexture, depthTest: false }));
  healthBar.position.y = 5.65;
  healthBar.scale.set(3.2, 0.3, 1);
  group.add(healthBar);
  group.userData.healthBarCanvas = barCanvas;
  group.userData.healthTexture = healthTexture;
  scene.add(group);
  return group;
}

function getBuildPlacement() {
  const facingYaw = Math.round(player.yaw / (Math.PI / 2)) * (Math.PI / 2);
  const forwardX = Math.sin(facingYaw);
  const forwardZ = Math.cos(facingYaw);
  const defaultPlacement = {
    x: Math.round((player.x + forwardX * 4) / 4) * 4,
    z: Math.round((player.z + forwardZ * 4) / 4) * 4,
    y: 0,
    yaw: facingYaw
  };
  const hit = getTarget();
  const support = hit?.structure;
  if (!support) return defaultPlacement;

  const wallType = selectedBuild === "wall" || selectedBuild === "spikeWall";
  const canSnap = wallType ? ["wall", "spikeWall"].includes(support.type)
    : selectedBuild === "floor" ? support.type === "floor"
      : selectedBuild === "stairs" ? ["floor", "wall", "spikeWall", "stairs"].includes(support.type)
        : ["floor", "wall", "spikeWall", "stairs"].includes(support.type);
  if (!canSnap) return defaultPlacement;

  let snapSide = "front";
  let x = support.x;
  let z = support.z;
  let y = support.y || 0;
  let yaw = facingYaw;
  if (wallType || selectedBuild === "floor") {
    const relativeHit = new THREE.Vector3(hit.point.x - support.x, 0, hit.point.z - support.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -(Math.PI - support.yaw));
    if (wallType) {
      const edge = relativeHit.x >= 0 ? 1 : -1;
      const perpendicular = Math.abs(Math.sin(facingYaw - support.yaw)) > 0.9;
      if (perpendicular) {
        const face = relativeHit.z >= 0 ? 1 : -1;
        const rotation = Math.PI - support.yaw;
        const cornerOffset = 2.21;
        snapSide = "corner";
        x += Math.cos(rotation) * edge * cornerOffset + Math.sin(rotation) * face * cornerOffset;
        z += -Math.sin(rotation) * edge * cornerOffset + Math.cos(rotation) * face * cornerOffset;
        yaw = facingYaw;
        return {
          x: Math.round(x * 100) / 100,
          z: Math.round(z * 100) / 100,
          y,
          yaw,
          snapToId: support.id,
          snapSide,
          snapCorner: { edge, face }
        };
      }
      snapSide = edge > 0 ? "x+" : "x-";
    } else if (Math.abs(relativeHit.x) >= Math.abs(relativeHit.z)) {
      snapSide = relativeHit.x >= 0 ? "x+" : "x-";
    } else {
      snapSide = relativeHit.z >= 0 ? "z+" : "z-";
    }
    const rotation = Math.PI - support.yaw;
    const localX = snapSide === "x+" ? 4 : snapSide === "x-" ? -4 : 0;
    const localZ = snapSide === "z+" ? 4 : snapSide === "z-" ? -4 : 0;
    x += Math.cos(rotation) * localX + Math.sin(rotation) * localZ;
    z += -Math.sin(rotation) * localX + Math.cos(rotation) * localZ;
    yaw = support.yaw;
  } else if (selectedBuild === "stairs") {
    x += forwardX * 4;
    z += forwardZ * 4;
    y += support.type === "stairs" ? 2.47 : support.type === "floor" ? 0.27 : 3.2;
  } else {
    snapSide = "top";
    y += support.type === "stairs" ? 2.47 : support.type === "floor" ? 0.27 : 3.2;
  }
  return {
    x: Math.round(x * 100) / 100,
    z: Math.round(z * 100) / 100,
    y,
    yaw,
    snapToId: support.id,
    snapSide
  };
}

function createPlacementPreview(type) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({
    color: 0xc3e49b,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });
  const addGhost = (geometry, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0xe7edc9, transparent: true, opacity: 0.72 })
    );
    outline.position.copy(mesh.position);
    group.add(outline);
  };

  if (type === "floor") {
    addGhost(new THREE.BoxGeometry(4, 0.22, 4), 0, 0.14, 0);
  } else if (type === "stairs") {
    for (let i = 0; i < 6; i++) {
      addGhost(new THREE.BoxGeometry(3.8, 0.28, 0.75), 0, 0.18 + i * 0.43, 1.8 - i * 0.65);
    }
  } else if (type === "wall" || type === "spikeWall") {
    addGhost(new THREE.BoxGeometry(4, 3.2, 0.42), 0, 1.6, 0);
  } else {
    const upgraded = type === "sentry2";
    addGhost(new THREE.BoxGeometry(upgraded ? 2.8 : 2.2, upgraded ? 4 : 3.2, upgraded ? 2.8 : 2.2), 0, upgraded ? 2 : 1.6, 0);
  }
  group.visible = false;
  group.userData.previewMaterial = material;
  return group;
}

function updateBuildPreview() {
  const role = gameState?.players.find((member) => member.id === playerId)?.class;
  if (!started || (role !== "builder" && role !== "engineer")) {
    if (placementPreview) placementPreview.visible = false;
    return;
  }
  if (!placementPreview || placementPreviewType !== selectedBuild) {
    if (placementPreview) {
      scene.remove(placementPreview);
      placementPreview.traverse((object) => {
        object.geometry?.dispose();
        if (object.material !== placementPreview.userData.previewMaterial) object.material?.dispose();
      });
      placementPreview.userData.previewMaterial.dispose();
    }
    placementPreview = createPlacementPreview(selectedBuild);
    placementPreviewType = selectedBuild;
    scene.add(placementPreview);
  }
  const placement = getBuildPlacement();
  placementPreview.position.set(placement.x, placement.y, placement.z);
  placementPreview.rotation.y = Math.PI - placement.yaw;
  placementPreview.visible = true;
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
    let mesh = structureMeshes.get(structure.id);
    if (!mesh) {
      mesh = createStructure(structure);
      structureMeshes.set(structure.id, mesh);
    }
    const barCanvas = mesh.userData.healthBarCanvas;
    const barContext = barCanvas.getContext("2d");
    const healthRatio = Math.max(0, structure.hp / structure.maxHp);
    barContext.clearRect(0, 0, barCanvas.width, barCanvas.height);
    barContext.fillStyle = "rgba(12,15,12,0.9)";
    barContext.fillRect(0, 0, barCanvas.width, barCanvas.height);
    barContext.fillStyle = "#d75d49";
    barContext.fillRect(3, 2, (barCanvas.width - 6) * healthRatio, barCanvas.height - 4);
    mesh.userData.healthTexture.needsUpdate = true;
    mesh.userData.healthBar.visible = healthRatio < 1;
  }
  for (const [id, mesh] of structureMeshes) {
    if (!activeStructures.has(id)) {
      scene.remove(mesh);
      structureMeshes.delete(id);
    }
  }

  if (!mushroomMesh) mushroomMesh = createMushroom();
  const mushroomRatio = Math.max(0, state.mushroom.hp / state.mushroom.maxHp);
  const mushroomCanvas = mushroomMesh.userData.healthBarCanvas;
  const mushroomContext = mushroomCanvas.getContext("2d");
  mushroomContext.clearRect(0, 0, mushroomCanvas.width, mushroomCanvas.height);
  mushroomContext.fillStyle = "rgba(12,15,12,0.92)";
  mushroomContext.fillRect(0, 0, mushroomCanvas.width, mushroomCanvas.height);
  mushroomContext.fillStyle = "#d75d49";
  mushroomContext.fillRect(4, 4, (mushroomCanvas.width - 8) * mushroomRatio, mushroomCanvas.height - 8);
  mushroomMesh.userData.healthTexture.needsUpdate = true;
  if (previousMushroomHealth > 0 && state.mushroom.hp <= 0) {
    showMessage("The Heartmushroom fell! Nobody can respawn now.");
  }
  previousMushroomHealth = state.mushroom.hp;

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
    const target = state.players.reduce((nearest, member) => {
      const currentDistance = Math.hypot(member.x - monster.x, member.z - monster.z);
      if (!nearest || currentDistance < nearest.distance) return { member, distance: currentDistance };
      return nearest;
    }, null);
    if (target) mesh.rotation.y = Math.atan2(-(target.member.x - monster.x), -(target.member.z - monster.z));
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
      const wasDown = player.hp <= 0;
      player.hp = member.hp;
      player.maxHp = member.maxHp;
      player.apples = member.apples;
      player.frozenUntil = member.frozenUntil;
      if (member.minerTool && member.minerTool !== selectedMinerTool) {
        selectedMinerTool = member.minerTool;
        showMessage(`Equipped ${selectedMinerTool}.`);
      }
      if (wasDown && member.hp > 0) {
        player.x = member.x;
        player.z = member.z;
        player.yaw = member.yaw;
        showMessage("You respawned at the Heartmushroom.");
      }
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
  for (const button of hotbar.querySelectorAll(".hotbar-item")) {
    const cooldownKey = button.dataset.cooldownKey;
    const remaining = cooldownKey ? Math.max(0, (self.cooldowns?.[cooldownKey] || 0) - Date.now()) : 0;
    button.disabled = remaining > 0;
    button.querySelector("span").textContent = remaining
      ? `${button.dataset.label} · ${Math.ceil(remaining / 100) / 10}s`
      : button.dataset.label;
  }
  const healthRatio = Math.max(0, Math.min(1, self.hp / self.maxHp));
  healthFill.style.width = `${healthRatio * 100}%`;
  healthFill.classList.toggle("low", healthRatio < 0.3);
  if (self.hp <= 0 && state.mushroom.hp <= 0) {
    healthText.textContent = "NO RESPAWNS";
  } else if (self.hp <= 0 && self.respawnAt) {
    healthText.textContent = `RESPAWN ${Math.ceil(Math.max(0, self.respawnAt - Date.now()) / 1000)}s`;
  } else {
    healthText.textContent = `${Math.ceil(self.hp)} / ${self.maxHp}`;
  }
  const mushroomRatio = Math.max(0, Math.min(1, state.mushroom.hp / state.mushroom.maxHp));
  mushroomFill.style.width = `${mushroomRatio * 100}%`;
  mushroomFill.classList.toggle("destroyed", state.mushroom.hp <= 0);
  mushroomHealth.textContent = state.mushroom.hp > 0
    ? `${Math.ceil(state.mushroom.hp)} / ${state.mushroom.maxHp}`
    : "DESTROYED · NO RESPAWNS";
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
  const sleeveColors = {
    builder: 0x9a784f,
    fighter: 0x9a4841,
    miner: 0x777b54,
    mage: 0x655a9b,
    engineer: 0x4d8290
  };
  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, 0.38, 3, 7),
    new THREE.MeshStandardMaterial({ color: sleeveColors[role] || 0x6a7057, roughness: 0.9 })
  );
  sleeve.position.set(-0.2, -0.28, 0.02);
  sleeve.rotation.z = 0.34;
  heldTool.add(sleeve);
  const glove = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x44362a, roughness: 0.95 })
  );
  glove.position.set(-0.08, 0.02, -0.02);
  heldTool.add(glove);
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
    hammer.position.set(0, 0.2, 0);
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

function getCooldownKey(role, action) {
  if (role === "mage") return action;
  if (role === "fighter") return action === "switch" ? "switchSword" : "craftSword";
  if (role === "miner" && action === "tool") return "switchTool";
  if (role === "miner" && action === "eat") return "eatApple";
  if (role === "miner" && action === "give") return "giveApple";
  return "";
}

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
    button.dataset.label = label;
    button.dataset.cooldownKey = getCooldownKey(role, action);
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
    startToolAction("equip");
    showMessage(`${classLabel(role)} selected: ${action}`);
  } else if (role === "fighter") {
    startToolAction("equip");
    if (action === "switch") sendNetwork({ type: "switchSword" });
    else sendNetwork({ type: "craftSword", sword: action });
  } else if (role === "mage") {
    currentSpell = action;
    castSpell(action);
  } else if (role === "miner") {
    if (action === "tool") {
      startToolAction("equip");
      sendNetwork({ type: "switchTool" });
    } else if (action === "eat") eatApple();
    else if (action === "give") giveApple();
  }
}

function getTarget() {
  const raycaster = new THREE.Raycaster();
  raycaster.far = 28;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const targets = [...nodeMeshes.values(), ...monsterMeshes.values(), ...structureMeshes.values()];
  const hit = raycaster.intersectObjects(targets, true)[0];
  if (!hit) return null;
  let object = hit.object;
  while (object && !object.userData.node && !object.userData.monsterType && !object.userData.structure) {
    object = object.parent;
  }
  if (!object) return null;
  return {
    node: object.userData.node || null,
    monsterId: object.userData.id || null,
    structure: object.userData.structure || null,
    point: hit.point,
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
  startToolAction("cast");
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
  if (ally) {
    startToolAction("use");
    sendNetwork({ type: "giveApple", targetId: ally.id });
  }
  else showMessage("No one is close enough to give an apple to.");
}

function eatApple() {
  startToolAction("use");
  sendNetwork({ type: "eatApple" });
}

function performClick() {
  if (!started || !gameState || player.hp <= 0) return;
  const self = gameState.players.find((member) => member.id === playerId);
  const role = self?.class;
  const hit = getTarget();
  if ((role === "builder" || role === "engineer")) {
    const placement = getBuildPlacement();
    startToolAction("build");
    sendNetwork({ type: "build", structure: selectedBuild, ...placement });
    return;
  }
  if (role === "miner" && hit?.node) {
    const requiredTool = hit.node.kind === "tree" ? "axe" : "pickaxe";
    if (selectedMinerTool !== requiredTool) {
      showMessage(`Equip your ${requiredTool} with X.`);
      return;
    }
    startToolAction("chop");
    sendNetwork({ type: "harvest", kind: hit.node.kind, nodeId: hit.node.id, tool: selectedMinerTool });
    return;
  }
  if (role === "fighter") startToolAction("swing");
  else if (role === "miner") startToolAction("chop");
  const monsterId = hit?.monsterId || targetMonsterId();
  if (role === "mage") castSpell(currentSpell);
  else if (monsterId) sendNetwork({ type: "attack", targetId: monsterId });
}

function updateTargetPrompt() {
  if (!started || !gameState) {
    targetPrompt.textContent = "";
    return;
  }
  const self = gameState.players.find((member) => member.id === playerId);
  const role = self?.class;
  const hit = getTarget();
  if ((role === "builder" || role === "engineer")) {
    const placement = getBuildPlacement();
    const remaining = Math.max(0, (self?.cooldowns?.build || 0) - Date.now());
    const snapHint = placement.snapSide
      ? ` · SNAP ${placement.snapSide === "top" ? "ON TOP" : placement.snapSide === "front" ? "IN FRONT" : placement.snapSide === "corner" ? "CORNER" : "BESIDE"} ${hit?.structure?.type.toUpperCase()}`
      : " · 4M GRID";
    targetPrompt.textContent = `CLICK TO PLACE ${selectedBuild.toUpperCase()}${snapHint}${remaining ? ` · ${Math.ceil(remaining / 100) / 10}s` : ""}`;
  } else if (role === "miner" && hit?.node) {
    const node = hit.node;
    const requiredTool = node.kind === "tree" ? "axe" : "pickaxe";
    if (selectedMinerTool !== requiredTool) {
      targetPrompt.textContent = `EQUIP ${requiredTool.toUpperCase()} · X`;
      return;
    }
    const variantNames = {
      normal: "normal yield", orange: "rich wood", red: "abundant wood",
      green: "rich metal", blue: "abundant metal"
    };
    const remaining = Math.max(0, (self.cooldowns?.harvest || 0) - Date.now());
    targetPrompt.textContent = `${node.kind === "tree" ? "FELL TREE" : "MINE ORE"} · ${variantNames[node.variant]}${remaining ? ` · ${Math.ceil(remaining / 100) / 10}s` : ""}`;
  } else if (hit?.monsterId) {
    const remaining = Math.max(0, (self?.cooldowns?.attack || 0) - Date.now());
    targetPrompt.textContent = `ATTACK MONSTER${remaining ? ` · ${Math.ceil(remaining / 100) / 10}s` : ""}`;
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
  if (!started || player.hp <= 0) return;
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

function startToolAction(type) {
  const now = Date.now();
  if (type === "swing") {
    if (now < swordSwingCooldownUntil) return;
    const weapon = gameState?.players.find((member) => member.id === playerId)?.sword;
    swordSwingCooldownUntil = now + (weapon === "storm" ? 700 : 550);
  }
  toolActionStartedAt = performance.now();
  toolActionType = type;
}

function updateCamera(now) {
  camera.position.set(player.x, 1.68 + (keys.has("w") || keys.has("s") ? Math.sin(now * 0.012) * 0.025 : 0), player.z);
  camera.rotation.set(player.pitch, player.yaw + Math.PI, 0, "YXZ");
  if (heldTool) {
    const moving = keys.has("w") || keys.has("s");
    const bob = Math.sin(now * 0.007) * (moving ? 0.035 : 0.008);
    let swingZ = 0;
    let swingX = 0;
    let swingY = 0;
    let offsetX = 0;
    let offsetY = 0;
    let offsetZ = 0;
    const progress = Math.min((now - toolActionStartedAt) / 420, 1);
    const ease = (value) => value * value * (3 - 2 * value);
    if (toolActionStartedAt && progress < 1) {
      if (toolActionType === "swing" || toolActionType === "chop") {
        const weight = toolActionType === "swing" ? 1 : 0.75;
        if (progress < 0.2) {
          const windup = ease(progress / 0.2);
          swingZ = -0.42 * weight * windup;
          swingX = 0.12 * windup;
          offsetX = 0.07 * windup;
          offsetY = 0.06 * windup;
        } else if (progress < 0.7) {
          const slash = ease((progress - 0.2) / 0.5);
          swingZ = -0.42 * weight + 1.65 * weight * slash;
          swingX = 0.12 - 0.72 * slash;
          swingY = -0.28 * slash;
          offsetX = 0.07 - 0.19 * slash;
          offsetY = 0.06 - 0.16 * slash;
          offsetZ = -0.12 * slash;
        } else {
          const recovery = ease((progress - 0.7) / 0.3);
          swingZ = 1.23 * weight * (1 - recovery);
          swingX = -0.6 * (1 - recovery);
          swingY = -0.28 * (1 - recovery);
          offsetX = -0.12 * (1 - recovery);
          offsetY = -0.1 * (1 - recovery);
          offsetZ = -0.12 * (1 - recovery);
        }
      } else if (toolActionType === "build") {
        if (progress < 0.25) {
          const windup = ease(progress / 0.25);
          swingZ = -0.3 * windup;
          offsetY = 0.1 * windup;
        } else if (progress < 0.62) {
          const strike = ease((progress - 0.25) / 0.37);
          swingZ = -0.3 + 0.95 * strike;
          swingX = -0.28 * strike;
          offsetY = 0.1 - 0.18 * strike;
          offsetZ = -0.1 * strike;
        } else {
          const recovery = ease((progress - 0.62) / 0.38);
          swingZ = 0.65 * (1 - recovery);
          swingX = -0.28 * (1 - recovery);
          offsetY = -0.08 * (1 - recovery);
          offsetZ = -0.1 * (1 - recovery);
        }
      } else if (toolActionType === "cast") {
        const cast = progress < 0.35 ? ease(progress / 0.35) : 1 - ease((progress - 0.35) / 0.65);
        swingX = -0.25 * cast;
        swingY = -0.2 * cast;
        offsetX = -0.08 * cast;
        offsetY = 0.2 * cast;
        offsetZ = -0.14 * cast;
      } else {
        const use = progress < 0.35 ? ease(progress / 0.35) : 1 - ease((progress - 0.35) / 0.65);
        swingX = -0.12 * use;
        offsetY = 0.16 * use;
        offsetZ = 0.05 * use;
      }
    }
    heldTool.position.set(0.48 + offsetX, -0.48 + offsetY, -0.85 + offsetZ);
    heldTool.rotation.set(-0.18 + swingX, swingY, bob + swingZ);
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
    startToolAction("equip");
    sendNetwork({ type: "switchSword" });
  } else if (key === "x" && gameState?.players.find((member) => member.id === playerId)?.class === "miner") {
    startToolAction("equip");
    sendNetwork({ type: "switchTool" });
  } else if (key === "f") {
    eatApple();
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
  updateBuildPreview();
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
