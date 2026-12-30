import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { saveGameStats } from "./dbOperation.js";
export { getLatestGameStats } from "./dbOperation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const statsFilePath = path.resolve(__dirname, "stats.json");

let stats = {
  totalGames: 0,
  totalGameTime: 0,
  humanWins: 0,
  aiWins: 0,
};

if (fs.existsSync(statsFilePath)) {
  try {
    const data = fs.readFileSync(statsFilePath, "utf8");
    stats = JSON.parse(data);
  } catch (error) {
    console.error("Failed to read stats file", error);
  }
}

function saveStats() {
  fs.writeFileSync(statsFilePath, JSON.stringify(stats, null, 2));
}

export const persistResult = (winner, gameDuration) => {
  stats.totalGames += 1;
  stats.totalGameTime += gameDuration;

  if (winner === "win") {
    stats.humanWins += 1;
  } else {
    stats.aiWins += 1;
  }

  saveStats();
  saveGameStats({
    totalGames: stats.totalGames,
    totalGameTime: stats.totalGameTime,
    humanWins: stats.humanWins,
    aiWins: stats.aiWins,
  });
};
