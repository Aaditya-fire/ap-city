
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json());

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3001;
const MAX_PLAYERS = 32;

const lobbies = new Map();

const ALLOWED_CHARACTERS = [
  "adventurer",
  "explorer",
  "builder",
  "racer"
];

const ALLOWED_VEHICLES = [
  "sports",
  "sedan",
  "offroad",
  "classic"
];

const ALLOWED_MAPS = [
  "city",
  "island",
  "blockworld",
  "creative",
  "arena"
];

const ALLOWED_BUILDINGS = [
  "wall",
  "floor",
  "ramp",
  "roof"
];

const COLORS = [
  "#3288ff",
  "#ff5757",
  "#35c987",
  "#ffc247",
  "#b17cff",
  "#ff75c8",
  "#ffffff",
  "#35d4d4"
];

app.get("/", (req, res) => {
  res.json({
    game: "AP City Multiplayer",
    status: "online",
    maxPlayers: MAX_PLAYERS,
    activeLobbies: lobbies.size,
    features: [
      "player synchronization",
      "character customization",
      "vehicle customization",
      "map synchronization",
      "building synchronization",
      "collectibles"
    ]
  });
});

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/[<>]/g, "")
    .slice(0, 20);
}

function validColor(value) {
  return COLORS.includes(String(value).toLowerCase());
}

function makePlayer(socket, displayName) {
  const name = cleanName(displayName);

  if (name.length < 2) return null;

  const colorIndex = Math.floor(Math.random() * COLORS.length);

  return {
    id: socket.id,
    name,

    x: 5,
    y: 0,
    z: 5,
    rotation: 0,

    vehicle: false,

    character: "adventurer",
    color: COLORS[colorIndex],

    carColor: "#3288ff",
    carModel: "sports",

    mapId: "city"
  };
}

function removeFromCurrentLobby(socket) {
  const lobbyId = socket.data.currentLobby;
  if (!lobbyId) return;

  const lobby = lobbies.get(lobbyId);

  if (lobby) {
    lobby.delete(socket.id);

    socket.to(lobbyId).emit("player-left", socket.id);

    if (lobby.size === 0) {
      lobbies.delete(lobbyId);
    }
  }

  socket.leave(lobbyId);
  socket.data.currentLobby = null;
}

function getLobby(socket) {
  const lobbyId = socket.data.currentLobby;
  if (!lobbyId) return null;

  return lobbies.get(lobbyId) || null;
}

function sendLobbyState(lobbyId) {
  const lobby = lobbies.get(lobbyId);
  if (!lobby) return;

  io.to(lobbyId).emit("lobby-state", {
    players: [...lobby.values()],
    buildings: lobby.buildings,
    collectibles: [...lobby.collectibles],
    mapId: lobby.mapId
  });
}

io.on("connection", socket => {

  // CREATE LOBBY
  socket.on("create-lobby", ({ displayName } = {}) => {
    removeFromCurrentLobby(socket);

    const player = makePlayer(socket, displayName);

    if (!player) {
      socket.emit(
        "lobby-error",
        "Please enter a name with at least 2 characters."
      );
      return;
    }

    let pin = null;

    for (let i = 0; i < 100; i++) {
      const candidate = String(
        Math.floor(1000 + Math.random() * 9000)
      );

      if (!lobbies.has(candidate)) {
        pin = candidate;
        break;
      }
    }

    if (!pin) {
      socket.emit("lobby-error", "Could not create a lobby.");
      return;
    }

    const lobby = new Map();
    lobby.set(socket.id, player);

    lobby.buildings = [];
    lobby.collectibles = new Set();
    lobby.mapId = "city";

    lobbies.set(pin, lobby);

    socket.data.currentLobby = pin;
    socket.join(pin);

    socket.emit("lobby-created", {
      lobbyId: pin,
      pin,
      playerId: socket.id,
      players: [...lobby.values()],
      buildings: lobby.buildings,
      collectibles: [],
      mapId: lobby.mapId
    });
  });

  // JOIN LOBBY
  socket.on("join-lobby", ({ lobbyId, displayName } = {}) => {
    const pin = String(lobbyId || "").trim();

    if (!/^\d{4}$/.test(pin)) {
      socket.emit("lobby-error", "Enter a valid four-digit PIN.");
      return;
    }

    const lobby = lobbies.get(pin);

    if (!lobby) {
      socket.emit("lobby-error", "Lobby not found.");
      return;
    }

    if (lobby.size >= MAX_PLAYERS) {
      socket.emit("lobby-error", "This lobby is full.");
      return;
    }

    const player = makePlayer(socket, displayName);

    if (!player) {
      socket.emit(
        "lobby-error",
        "Please enter a name with at least 2 characters."
      );
      return;
    }

    removeFromCurrentLobby(socket);

    lobby.set(socket.id, player);

    socket.data.currentLobby = pin;
    socket.join(pin);

    socket.emit("lobby-joined", {
      lobbyId: pin,
      playerId: socket.id,
      players: [...lobby.values()],
      buildings: lobby.buildings,
      collectibles: [...lobby.collectibles],
      mapId: lobby.mapId
    });

    socket.to(pin).emit("player-joined", player);
  });

  // PLAYER MOVEMENT
  socket.on("player-update", data => {
    const lobby = getLobby(socket);
    const player = lobby?.get(socket.id);

    if (!player || !data) return;

    const number = value =>
      Number.isFinite(Number(value))
        ? Math.max(-400, Math.min(400, Number(value)))
        : 0;

    player.x = number(data.x);
    player.y = number(data.y);
    player.z = number(data.z);
    player.rotation = number(data.rotation);
    player.vehicle = Boolean(data.vehicle);

    if (ALLOWED_MAPS.includes(data.mapId)) {
      player.mapId = data.mapId;
    }

    socket.to(socket.data.currentLobby)
      .emit("player-updated", player);
  });

  // CHARACTER CUSTOMIZATION
  socket.on("customize-player", data => {
    const lobby = getLobby(socket);
    const player = lobby?.get(socket.id);

    if (!player || !data) return;

    if (ALLOWED_CHARACTERS.includes(data.character)) {
      player.character = data.character;
    }

    if (validColor(data.color)) {
      player.color = data.color.toLowerCase();
    }

    socket.to(socket.data.currentLobby)
      .emit("player-customized", player);
  });

  // VEHICLE CUSTOMIZATION
  socket.on("customize-vehicle", data => {
    const lobby = getLobby(socket);
    const player = lobby?.get(socket.id);

    if (!player || !data) return;

    if (validColor(data.carColor)) {
      player.carColor = data.carColor.toLowerCase();
    }

    if (ALLOWED_VEHICLES.includes(data.carModel)) {
      player.carModel = data.carModel;
    }

    socket.to(socket.data.currentLobby)
      .emit("vehicle-customized", player);
  });

  // CHANGE MAP FOR THE WHOLE LOBBY
  socket.on("change-map", data => {
    const lobby = getLobby(socket);

    if (!lobby || !data) return;

    // Only the lobby host can change the map.
    const hostId = [...lobby.keys()][0];

    if (socket.id !== hostId) {
      socket.emit("lobby-error", "Only the host can change the map.");
      return;
    }

    if (!ALLOWED_MAPS.includes(data.mapId)) return;

    lobby.mapId = data.mapId;

    for (const player of lobby.values()) {
      player.mapId = data.mapId;
      player.x = 5;
      player.y = 0;
      player.z = 5;
    }

    io.to(socket.data.currentLobby).emit("map-changed", {
      mapId: data.mapId
    });

    sendLobbyState(socket.data.currentLobby);
  });

  // BUILDING PLACEMENTS
  socket.on("place-building", data => {
    const lobby = getLobby(socket);

    if (!lobby || !data) return;
    if (!ALLOWED_BUILDINGS.includes(data.type)) return;

    if (lobby.buildings.length >= 500) {
      socket.emit("lobby-error", "This world has reached its building limit.");
      return;
    }

    const building = {
      id: `${socket.id}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      owner: socket.id,
      type: data.type,
      x: Math.max(-300, Math.min(300, Number(data.x) || 0)),
      y: Math.max(0, Math.min(100, Number(data.y) || 0)),
      z: Math.max(-300, Math.min(300, Number(data.z) || 0)),
      rotation: Number(data.rotation) || 0
    };

    lobby.buildings.push(building);

    io.to(socket.data.currentLobby)
      .emit("building-placed", building);
  });

  // REMOVE A BUILDING
  socket.on("remove-building", ({ buildingId } = {}) => {
    const lobby = getLobby(socket);
    if (!lobby) return;

    const index = lobby.buildings.findIndex(
      building =>
        building.id === buildingId &&
        building.owner === socket.id
    );

    if (index === -1) return;

    lobby.buildings.splice(index, 1);

    io.to(socket.data.currentLobby).emit(
      "building-removed",
      buildingId
    );
  });

  // COLLECTIBLES
  socket.on("collect-item", ({ itemId } = {}) => {
    const lobby = getLobby(socket);
    if (!lobby || !itemId) return;

    const id = String(itemId).slice(0, 80);

    if (lobby.collectibles.has(id)) return;

    lobby.collectibles.add(id);

    io.to(socket.data.currentLobby).emit(
      "item-collected",
      {
        itemId: id,
        playerId: socket.id
      }
    );
  });

  // REQUEST CURRENT WORLD STATE
  socket.on("request-world-state", () => {
    const lobby = getLobby(socket);
    if (!lobby) return;

    socket.emit("lobby-state", {
      players: [...lobby.values()],
      buildings: lobby.buildings,
      collectibles: [...lobby.collectibles],
      mapId: lobby.mapId
    });
  });

  // DISCONNECT
  socket.on("disconnect", () => {
    removeFromCurrentLobby(socket);
  });

});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`AP City server running on port ${PORT}`);
});
