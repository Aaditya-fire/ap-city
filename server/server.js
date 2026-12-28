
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

app.get("/", (req, res) => {
  res.json({
    game: "AP City Multiplayer",
    status: "online",
    maxPlayers: MAX_PLAYERS,
    activeLobbies: lobbies.size
  });
});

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

io.on("connection", (socket) => {

  // HOST: Create a new lobby.
  socket.on("create-lobby", ({ displayName } = {}) => {
    removeFromCurrentLobby(socket);

    let pin = null;

    for (let attempt = 0; attempt < 100; attempt++) {
      const candidate = String(
        Math.floor(1000 + Math.random() * 9000)
      );

      if (!lobbies.has(candidate)) {
        pin = candidate;
        break;
      }
    }

    if (!pin) {
      socket.emit("lobby-error", "Could not create a lobby. Try again.");
      return;
    }

    const player = {
      id: socket.id,
      name: String(displayName || "Player").slice(0, 20),
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      vehicle: false
    };

    const lobby = new Map();
    lobby.set(socket.id, player);

    lobbies.set(pin, lobby);
    socket.data.currentLobby = pin;
    socket.join(pin);

    socket.emit("lobby-created", {
      lobbyId: pin,
      pin,
      playerId: socket.id,
      players: [...lobby.values()]
    });
  });

  // JOIN: Join an existing lobby using its PIN.
  socket.on("join-lobby", ({ lobbyId, displayName } = {}) => {
    const pin = String(lobbyId || "").trim();

    if (!/^\d{4}$/.test(pin)) {
      socket.emit("lobby-error", "Enter a valid four-digit PIN.");
      return;
    }

    const lobby = lobbies.get(pin);

    if (!lobby) {
      socket.emit("lobby-error", "Lobby not found. Check the PIN.");
      return;
    }

    if (lobby.size >= MAX_PLAYERS) {
      socket.emit("lobby-error", "This lobby is full.");
      return;
    }

    removeFromCurrentLobby(socket);

    const player = {
      id: socket.id,
      name: String(displayName || "Player").slice(0, 20),
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      vehicle: false
    };

    lobby.set(socket.id, player);
    socket.data.currentLobby = pin;
    socket.join(pin);

    socket.emit("lobby-joined", {
      lobbyId: pin,
      playerId: socket.id,
      players: [...lobby.values()]
    });

    socket.to(pin).emit("player-joined", player);
  });

  // PLAYER MOVEMENT.
  socket.on("player-update", (data) => {
    const lobbyId = socket.data.currentLobby;
    if (!lobbyId) return;

    const lobby = lobbies.get(lobbyId);
    const player = lobby?.get(socket.id);

    if (!player || !data) return;

    player.x = Number(data.x) || 0;
    player.y = Number(data.y) || 0;
    player.z = Number(data.z) || 0;
    player.rotation = Number(data.rotation) || 0;
    player.vehicle = Boolean(data.vehicle);

    socket.to(lobbyId).emit("player-updated", player);
  });

  // DISCONNECT.
  socket.on("disconnect", () => {
    removeFromCurrentLobby(socket);
  });

});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`AP City server running on port ${PORT}`);
});
