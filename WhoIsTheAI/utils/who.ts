import { Platform } from "react-native";
import { io } from "socket.io-client";

export const localOnly = "Requires local AI models. Local play only.";
export function canWatch() {
  return Platform.OS === "web" && process.env.EXPO_PUBLIC_WHO_ENABLED === "true" &&
    typeof window !== "undefined" && window.self === window.top &&
    ["http://127.0.0.1:8081", "http://localhost:8081"].includes(window.location.origin);
}

export function spectator() {
  if (!canWatch()) throw Error(localOnly);
  return io("http://127.0.0.1:3000/who", {
    autoConnect: false, forceNew: true, transports: ["websocket"], reconnection: false, timeout: 6000,
  });
}

export const models = {
  qwen: "Qwen", deepseek: "DeepSeek", glm: "GLM", gemma: "Gemma",
  llama: "Llama", nemotron: "Nemotron", oss: "GPT-OSS",
};
export const strategies = {
  normal: "Normal", style: "Style Change", mimic: "Mimic", concise: "Concise",
  dumb: "Play Dumb", ambiguous: "Ambiguous", abstain: "Abstain", adaptive: "Adaptive",
};
export type Key = keyof typeof models;
export type Strategy = keyof typeof strategies;
export const roster = Object.keys(models) as Key[];
export type Config = {
  models: Key[];
  bank: "classic" | "mixed";
  rounds: number;
  strategy: Strategy;
  overrides: Partial<Record<Key, Strategy>>;
};
export type Catalog = { missing: Key[]; error: string | null };
export type Status = "valid" | "abstain" | "failed" | "invalid" | "timeout";
export type Anonymous = { alias: string; status?: Status; text?: string };
export type Player = Anonymous & {
  key: Key; strategy: Strategy; used?: Strategy[]; mimic?: Key; correct: boolean | null; reason?: string;
};
export type Round = {
  round: number; rounds: number; question: string; kind: string; players: Player[];
  guesses: { judge: Key; target: Key; choice?: Key; status: Status; reason?: string }[];
};
export type Score = {
  key: Key; rounds: number; valid: number; passes: number; graded: number; correct: number;
  detected: number; guesses: number; exposed: number; judged: number;
};
export type Live = {
  phase: "answering" | "guessing"; round: number; rounds: number; question: string; kind: string;
  players: Anonymous[]; paused: boolean; completed: number; total: number;
};
export type Reveal = {
  phase: "reveal"; round: number; rounds: number; history: Round[]; totals: Score[]; warning?: string;
};
export type Game = { phase: "idle" } | Live | Reveal;
