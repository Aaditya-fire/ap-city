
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
    maxPlayers: MAX_PLAYERS
  });
});

io.on("connection", (socket) => {
  let currentLobby = null;

  socket.on("join-lobby", ({ lobbyId, displayName }) => {
    if (!lobbyId || typeof lobbyId !== "string") return;

    const name = String(displayName || "Player").slice(0, 20);

    let lobby = lobbies.get(lobbyId);

    if (!lobby) {
      lobby = new Map();
      lobbies.set(lobbyId, lobby);
    }

    if (lobby.size >= MAX_PLAYERS) {
      socket.emit("lobby-error", "This lobby is full.");
      return;
    }

    if (currentLobby && lobbies.has(currentLobby)) {
      lobbies.get(currentLobby).delete(socket.id);
      socket.leave(currentLobby);
    }

    currentLobby = lobbyId;

    const player = {
      id: socket.id,
      name,
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      vehicle: false
    };

    lobby.set(socket.id, player);
    socket.join(lobbyId);

    socket.emit("lobby-joined", {
      lobbyId,
      playerId: socket.id,
      players: [...lobby.values()]
    });

    socket.to(lobbyId).emit("player-joined", player);
  });

  socket.on("player-update", (data) => {
    if (!currentLobby || !lobbies.has(currentLobby)) return;

    const lobby = lobbies.get(currentLobby);
    const player = lobby.get(socket.id);

    if (!player || !data) return;

    player.x = Number(data.x) || 0;
    player.y = Number(data.y) || 0;
    player.z = Number(data.z) || 0;
    player.rotation = Number(data.rotation) || 0;
    player.vehicle = Boolean(data.vehicle);

    socket.to(currentLobby).emit("player-updated", player);
  });

  socket.on("disconnect", () => {
    if (!currentLobby || !lobbies.has(currentLobby)) return;

    const lobby = lobbies.get(currentLobby);
    lobby.delete(socket.id);

    socket.to(currentLobby).emit("player-left", socket.id);

    if (lobby.size === 0) {
      lobbies.delete(currentLobby);
    }
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`AP City server running on port ${PORT}`);
});
