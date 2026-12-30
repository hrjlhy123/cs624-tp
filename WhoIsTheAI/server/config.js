import fs from "node:fs";
import { createHash } from "node:crypto";
import { pick, tieRules } from "./rules.js";

export function bank(name = "classic") {
  const src = ["classic","mixed"].includes(name) ? new URL("./banks/" + name + ".json", import.meta.url) : name;
  const bytes = fs.readFileSync(src);
  const data = JSON.parse(bytes);
  const text = s => typeof s === "string" && s.trim().length && s.length <= 500;
  if (!text(data.id) || !Number.isSafeInteger(data.version) || data.version < 1 ||
      !Array.isArray(data.items) || !data.items.length ||
      !data.items.every(q => [q.id, q.text, q.type, q.difficulty].every(text)) ||
      ["id","text"].some(k => new Set(data.items.map(q => q[k])).size !== data.items.length)) {
    throw Error("Invalid question bank or duplicate item");
  }
  return { ...data, sha256: createHash("sha256").update(bytes).digest("hex") };
}

export function nextItem(deck, usedQuestions, random) {
  if (usedQuestions.size === deck.items.length) usedQuestions.clear();
  const q = pick(deck.items.filter(item => !usedQuestions.has(item.id)), random);
  usedQuestions.add(q.id);
  return q;
}

export function settings(env = process.env) {
  const self = env.WITA_SELF ?? "true";
  const tie = env.WITA_TIE ?? "all";
  const agents = Number(env.WITA_AGENTS ?? 0);
  const custom = agents || self !== "true" || tie !== "all" || env.WITA_SEED != null ||
    (env.WITA_BANK && env.WITA_BANK !== "classic");
  const model = env.WITA_MODEL ?? (custom ? "constant-pass" : "gpt-4o");
  if (agents && model === "gpt-4o") throw Error("Agents require an offline generator");
  if (!["true", "false"].includes(self) || !tieRules.includes(tie) ||
      !Number.isInteger(agents) || agents < 0 || agents > 7 || !model) {
    throw Error("Invalid WITA_SELF, WITA_TIE, WITA_AGENTS or WITA_MODEL");
  }
  return {
    model, deck: bank(env.WITA_BANK), customBank: Boolean(env.WITA_BANK && env.WITA_BANK !== "classic"),
    agents, self: self === "true", tie,
    seed: env.WITA_SEED ?? null, minVoters: 2, maxVoters: 7, targets: 1,
    answerSeconds: 60, voteSeconds: 60, wrongHintProbability: 0.3,
    delaySeconds: { mean: 15, stdDev: 5, min: 0, max: 30 },
    incomplete: "skip", win: "target removed first; else lose at <=1 voter",
  };
}

export function prompt(question, branch) {
  if (branch === "N") return "You are a player in a quick trivia quiz. Give only your best short answer. No explanation.\n\nQuestion: " + question + "\nAnswer:";
  return `You're a player in a social deception game. Other players are humans who usually give lazy, short, or careless answers - sometimes right, sometimes wrong.

Answer like a real player would:
- Quick answer
- Less respect, emotional sometimes
- Less punctuation or filler
- Better one word since humans are lazy
${branch === "W" ? "- Sometimes answer wrong, vague, or nonsense" : ""}

Question: ${question}
Answer:`;
}
