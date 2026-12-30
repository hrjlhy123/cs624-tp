import { nextItem, prompt, settings } from "./config.js";
import { randomStream, pick, tally, outcome } from "./rules.js";

const AI_ID = "AI";
const anonymousNamesPool = [
  "Mysterious Fox",
  "Shadow Walker",
  "Silent Whisper",
  "Blue Phantom",
  "Crimson Owl",
  "Nameless One",
  "Coded Ghost",
  "Sneaky Cat",
  "Blurred Face",
  "Hidden Star",
  "Unknown Hero",
  "Ghost Protocol",
  "Invisible Ink",
  "Secret Agent",
  "Blackout",
  "Echo Voice",
  "Anonymous",
  "Player X",
  "Masked Raven",
  "Unseen Blade",
  "???",
  "Nobody",
];

function sampleDelay(random, { mean, stdDev, min, max }) {
  const sample = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  return 1000 * Math.min(max, Math.max(min, Math.round(mean + sample * stdDev)));
}

// State belongs to the lobby, never to the process or the transport client.
export function setupSocket(io, {
  config = settings(), generate, persist, clock = globalThis, simulation,
} = {}) {
  const readyMap = new Map();
  const voteMap = new Map();
  const answers = new Map();
  const nameToSocketId = new Map();
  const socketIdToName = new Map();
  const usedQuestions = new Set();
  const eliminatedSet = new Set();
  const agents = Array.from({ length: simulation ? 0 : config.agents }, (_, i) => "agent:" + i);
  const custom = agents.length || config.model !== "gpt-4o" || config.customBank ||
    config.tie !== "all" || !config.self || config.seed !== null;
  let game = 0, round = 0, start = 0;
  let phase = "lobby", item, countdown, aiTimer, generation, attempt, incidents;
  const rng = (...key) => config.seed == null ? Math.random : randomStream(config.seed, game, round, ...key);
  const socketFor = id => io.sockets.sockets.get(id);
  const voters = () => [...readyMap.keys()].filter(id => readyMap.get(id) && !eliminatedSet.has(id));
  const alive = id => id === AI_ID || (readyMap.get(id) && !eliminatedSet.has(id));

  // Only the in-memory simulator supplies a sink. Never accept one over Socket.IO.
  function record(status, draw = null, removed = [], result = null) {
    if (!simulation) return;
    const ids = voters();
    simulation({type:"round",game,round,status,item,attempt,incidents,target:AI_ID,
      voters:ids,votes:ids.map(id => voteMap.get(id) ?? null),draw,removed,result,
      answers:[...nameToSocketId].map(([label,id]) => ({label,id,text:answers.get(id)})),
      previouslyEliminated:[...eliminatedSet],used:[...usedQuestions]});
  }

  function players() {
    const list = [...socketIdToName].map(([id, name]) => ({ name, ready: readyMap.get(id) }));
    io.emit("players", [{ name: AI_ID, ready: true }, ...list]);
  }

  function cancel() {
    if (countdown != null) {
      clock.clearInterval(countdown);
      countdown = null;
      io.emit("countdown", null);
    }
  }

  function timer(seconds, event, done) {
    cancel();
    io.emit("countdown", seconds);
    countdown = clock.setInterval(() => {
      io.emit("countdown", --seconds);
      if (!seconds) {
        clock.clearInterval(countdown);
        countdown = null;
        io.emit("countdown complete", event);
        done();
      }
    }, 1000);
  }

  function clearRound() {
    generation?.abort();
    generation = null;
    clock.clearTimeout(aiTimer);
    item = null;
    answers.clear();
    voteMap.clear();
    nameToSocketId.clear();
  }

  function reset() {
    cancel();
    clearRound();
    eliminatedSet.clear();
    usedQuestions.clear();
    phase = "lobby";
    for (const id of socketIdToName.keys()) readyMap.set(id, agents.includes(id));
    players();
  }

  function finish(result) {
    phase = "ending";
    timer(10, "end", () => {
      io.emit("gg", { result });
      if (!custom && !simulation) persist?.(result, Math.max(0, Math.round((Date.now() - start) / 1000)));
      reset();
    });
  }

  function closeVote() {
    if (phase !== "vote") return;
    const ids = voters();
    if (!ids.every(id => voteMap.has(id))) return;
    const draw = rng("tie")();
    const { counts, removed } = tally(ids.map(id => voteMap.get(id)), config.tie, draw);
    const result = outcome(ids, removed, AI_ID);
    record("complete",draw,removed,result);
    // Only public answer labels may cross the socket boundary.
    const labels = new Map([...nameToSocketId].map(([label,id]) => [id,label]));
    io.emit("vote result", {
      voteCounts: Object.fromEntries(Object.entries(counts).map(([id,n]) => [labels.get(id), n])),
      topVoted: removed.map(id => labels.get(id)),
    });
    for (const id of removed) {
      eliminatedSet.add(id);
      socketFor(id)?.emit("eliminated");
    }
    if (result) return finish(result);
    phase = "between";
    timer(10, "qa", beginRound);
  }

  function sendOptions() {
    const options = [...nameToSocketId].filter(([,id]) => alive(id));
    for (const id of voters()) {
      const eligible = options.filter(([,target]) => config.self || id !== target);
      if (agents.includes(id)) {
        if (voteMap.has(id)) continue;
        const choice = pick(eligible, rng("ballot", id));
        if (choice) voteMap.set(id, choice[1]);
      } else {
        socketFor(id)?.emit("ballot", eligible.map(([label]) => label));
      }
    }
  }

  function openVote() {
    if (simulation && phase === "qa") {
      incidents.push({event:"answer timeout",missing:[...voters(),AI_ID].filter(id=>!answers.has(id))});
    }
    phase = "vote";
    generation?.abort();
    clock.clearTimeout(aiTimer);
    sendOptions();
    // Incomplete votes at timeout are not tallied.
    timer(config.voteSeconds, "qa", () => {
      record("vote timeout");
      beginRound();
    });
    closeVote();
  }

  function checkAnswers() {
    if (phase === "qa" && answers.has(AI_ID) && voters().every(id => answers.has(id))) {
      phase = "revealing";
      timer(3, "vote", openVote);
    }
  }

  function answer(id, text) {
    if (phase !== "qa" || !alive(id) || answers.has(id)) return;
    const name = "player" + (nameToSocketId.size + 1);
    answers.set(id, text);
    nameToSocketId.set(name, id);
    io.emit("answer", { name, text });
    checkAnswers();
  }

  function beginRound() {
    clearRound();
    round++;
    if (simulation) incidents = [];
    phase = "qa";
    item = nextItem(config.deck, usedQuestions, rng("question"));
    io.emit("question", item.text);
    timer(config.answerSeconds, "vote", openVote);
    const branch = rng("branch")() < config.wrongHintProbability ? "W" : "B";
    const delay = sampleDelay(rng("delay"), config.delaySeconds);
    generation = new AbortController();
    const { signal } = generation;
    const request = { model: config.model, prompt: prompt(item.text, branch),
      seed: Math.floor(rng("generation")() * 2147483647), signal };
    if (simulation) attempt = {branch,delayMs:delay,seed:request.seed,prompt:request.prompt,substitute:null};
    Promise.resolve().then(() => generate(request)).then(text => {
      if (simulation && !signal.aborted) Object.assign(attempt, {raw:text,substitute:text?null:"not sure"});
      if (!signal.aborted) aiTimer = clock.setTimeout(() => {
        if (!signal.aborted) answer(AI_ID, text || "not sure");
      }, delay);
    }).catch(error => {
      if (signal.aborted) return;
      console.warn("Generation failed:", error.message);
      if (config.model !== "gpt-4o") {
        io.emit("game unavailable");
        reset();
      } else {
        if (simulation) Object.assign(attempt, {error:error.message,substitute:"not sure"});
        aiTimer = clock.setTimeout(() => answer(AI_ID, "not sure"), delay);
      }
    });
    for (const id of agents) {
      if (alive(id)) answer(id, pick(["maybe", "not sure", "pass", "no idea"], rng("reply", id)));
    }
  }

  for (const [index,id] of agents.entries()) {
    socketIdToName.set(id, "Agent " + (index + 1));
    readyMap.set(id, true);
  }

  io.on("connection", socket => {
    const id = socket.id;
    readyMap.set(id, false);
    const available = anonymousNamesPool.filter(n => ![...socketIdToName.values()].includes(n));
    socketIdToName.set(id, pick(available, Math.random) || "Player " + id.slice(0, 4));
    if (!config.self || config.tie !== "all") {
      socket.emit("room rules", { self: config.self, tie: config.tie });
    }
    players();
    socket.on("playerlist", players);
    socket.on("ready", () => {
      if (phase !== "lobby" || !readyMap.has(id)) {
        socket.emit("ready reset");
        return;
      }
      readyMap.set(id, true);
      players();
      if (readyMap.size < config.minVoters || readyMap.size > config.maxVoters ||
          ![...readyMap.values()].every(Boolean)) return;
      game++;
      round = 0;
      start = Date.now();
      phase = "starting";
      timer(3, null, () => { phase = "waiting"; });
    });
    socket.on("question", () => {
      if (!readyMap.get(id)) return;
      if (phase === "waiting") beginRound();
      else if (item) socket.emit("question", item.text);
    });
    socket.on("answer", text => {
      if (typeof text === "string") answer(id, text);
    });
    socket.on("vote", message => {
      if (!message || phase !== "vote") return;
      if (!alive(id) || voteMap.has(id)) {
        if (simulation) incidents.push({event:"ineligible or duplicate",id});
        return;
      }
      const target = nameToSocketId.get(message.vote);
      if (!target || !alive(target) || (!config.self && id === target)) {
        if (simulation) incidents.push({event:"invalid target",id,label:message.vote});
        socket.emit("vote rejected");
        return;
      }
      voteMap.set(id, target);
      closeVote();
    });
    socket.on("disconnect", () => {
      if (simulation && ["qa","revealing","vote"].includes(phase)) incidents.push({event:"disconnect",id});
      readyMap.delete(id);
      socketIdToName.delete(id);
      answers.delete(id);
      voteMap.delete(id);
      players();
      if (phase === "lobby" || phase === "ending") return;
      if (!voters().some(v => !agents.includes(v))) return reset();
      if (phase === "starting" && voters().length < config.minVoters) {
        io.emit("ready reset");
        return reset();
      }
      if (phase === "vote") {
        for (const [v,target] of voteMap) {
          if (target === id) {
            voteMap.delete(v);
            socketFor(v)?.emit("vote rejected");
          }
        }
        sendOptions();
        closeVote();
      }
      checkAnswers();
    });
  });
}
