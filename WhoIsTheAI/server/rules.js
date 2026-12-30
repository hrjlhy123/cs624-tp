// Independent streams keep sampling, presentation and tie-breaking decoupled.
export function randomStream(...keys) {
  let state = 2166136261;
  for (const c of JSON.stringify(keys)) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(values, random) {
  if (!values.length) return null;
  const cap = 4294967296 - (4294967296 % values.length);
  let value;
  do { value = Math.floor(random() * 4294967296); } while (value >= cap);
  return values[value % values.length];
}

export const tieRules = ["all", "single", "none"];

export function tally(ballots, tie = "all", draw = 0) {
  if (!tieRules.includes(tie) || !(draw >= 0 && draw < 1)) throw Error("Invalid tie rule/draw");
  const counts = new Map();
  for (const id of ballots) counts.set(id, (counts.get(id) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  const leaders = [...counts.keys()].filter(id => counts.get(id) === max);
  let removed = leaders;
  if (leaders.length > 1 && tie !== "all") {
    removed = tie === "single" ? [leaders[Math.floor(draw * leaders.length)]] : [];
  }
  return { counts: Object.fromEntries(counts), leaders, removed };
}

export function outcome(voters, removed, target) {
  if (removed.includes(target)) return "win";
  return voters.filter(id => !removed.includes(id)).length <= 1 ? "lose" : null;
}

export function replay(voters, target, votes, draw) {
  const complete = votes.length === voters.length && votes.every(v => v != null);
  return tieRules.map(rule => {
    const result = tally(votes.filter(v => v != null), rule, draw);
    if (!complete) result.removed = [];
    return {
      rule, complete, ...result,
      targetVotes: result.counts[target] ?? 0,
      tied: complete && result.leaders.length > 1,
      hit: result.removed.includes(target),
      falseRemovals: result.removed.filter(id => id !== target).length,
      outcome: complete ? outcome(voters, result.removed, target) : null,
    };
  });
}
