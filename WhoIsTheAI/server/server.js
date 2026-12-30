import cors from "cors";
import express from "express";
import http from "http";
import { Server } from "socket.io";
import { setupSocket } from "./socketHandler.js";
import { settings } from "./config.js";
import { generator } from "./AI.js";
import { enabledHere, registerWho } from "./who/access.js";

const config = settings();
if (config.agents === config.maxVoters) throw Error("Use lab/run.js simulate for all-agent games");
const local = config.model !== "gpt-4o" || config.agents > 0;
if (local && process.env.NODE_ENV === "production") throw Error("Local rooms disabled in production");
const generate = await generator(config.model);
const statsStore = local ? null : await import("./stats.js");

const app = express();
app.use(cors());

app.get("/dashboard", async (req, res) => {
  if (!statsStore) return res.status(404).json({ error: "No local statistics" });
  const stats = await statsStore.getLatestGameStats();
  if (!stats) return res.status(500).json({ error: "No data" });
  res.json(stats);
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

setupSocket(io, { config, generate, persist: statsStore?.persistResult });

let spectator;
if (enabledHere()) {
  const { spectatorRoom } = await import("./who/channel.js");
  spectator=spectatorRoom();
  const stop=()=>{
    spectator.stop();
    io.close();
  };
  process.once("SIGINT",stop);
  process.once("SIGTERM",stop);
}
registerWho(io,spectator?.attach);

const PORT = 3000;
server.listen(PORT, local || spectator ? "127.0.0.1" : undefined, () => {
  console.log(`✅ Socket.IO server running at http://localhost:${PORT}`);
});
