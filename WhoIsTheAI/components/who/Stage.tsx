import Feather from "@expo/vector-icons/Feather";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { models, strategies, type Anonymous, type Live, type Player, type Reveal, type Round, type Score } from "../../utils/who";
import { Button, Tabs, blue, mint, peach, s } from "./Controls";

const states = { valid: "Answered", abstain: "Pass", invalid: "Invalid output", failed: "Inference failed", timeout: "Timed out" };
const percent = (n: number, d: number) => d ? Number((100 * n / d).toFixed(1)) + "%" : "N/A";

function Answer({ player, index }: { player: Anonymous | Player; index: number }) {
  const { alias, status, text } = player;
  const error = status && status !== "valid" && status !== "abstain";
  const revealed = "key" in player;
  return (
    <View style={[s.row, styles.reply]}>
      <Text style={styles.index}>{String(index + 1).padStart(2, "0")}</Text>
      <View style={[s.fill, { gap: 5 }]}>
        <View style={s.wrap}>
          <Text style={s.label}>{alias}</Text>
          {revealed && <>
            <Feather name="arrow-right" size={14} color={blue} />
            <Text style={s.accent}>{models[player.key]}</Text>
          </>}
        </View>
        {status ? (
          <Text selectable style={error ? s.error : status === "abstain" ? s.muted : s.body}>
            {text ?? states[status]}{revealed && player.reason ? ": " + player.reason : ""}
          </Text>
        ) : <Text style={s.muted}>Waiting</Text>}
        {revealed && (
          <Text style={s.muted}>
            {strategies[player.strategy]}
            {player.strategy === "adaptive" && player.used ? ": " + player.used.map(k => strategies[k]).join(" + ") : ""}
            {player.mimic ? " (" + models[player.mimic] + ")" : ""}
            {player.correct != null ? (player.correct ? "  /  Answer matched" : "  /  No match") : ""}
          </Text>
        )}
      </View>
    </View>
  );
}

export function Watching({ game, control, busy }: {
  game: Live; control: (action: string) => void; busy: boolean;
}) {
  const answering = game.phase === "answering";
  const done = answering ? game.players.filter(p => p.status).length : game.completed;
  const count = answering ? game.players.length : game.total;
  return (
    <View style={s.stack}>
      <View style={[s.wrap, s.between]}>
        <View accessibilityLiveRegion="polite" style={s.row}>
          {game.paused ? <Feather name="pause" size={17} color={peach} /> : <ActivityIndicator size="small" color={mint} />}
          <Text style={s.accent}>{game.paused ? "Paused" : answering ? "Answering" : "Guessing"}  {done}/{count}</Text>
        </View>
        <View style={s.row}>
          <Button label={game.paused ? "Resume" : "Pause"} icon={game.paused ? "play" : "pause"}
            disabled={busy} onPress={() => control(game.paused ? "resume" : "pause")} />
          <Button label={busy ? "Stopping..." : "Cancel"} icon="x" disabled={busy} onPress={() => control("cancel")} />
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${count ? 100 * done / count : 0}%` }]} />
      </View>
      <Text style={styles.question}>{game.question}</Text>
      {game.players.map((p, i) => <Answer key={p.alias} player={p} index={i} />)}
    </View>
  );
}

function Ranking({ totals, detection }: { totals: Score[]; detection: boolean }) {
  const rows = totals.map(p => {
    const n = detection ? p.detected : p.exposed;
    const d = detection ? p.guesses : p.judged;
    return { key: p.key, n, d, sort: d ? (detection ? -1 : 1) * n / d : Infinity };
  }).sort((a, b) => a.sort - b.sort);
  const color = detection ? mint : peach;
  return (
    <View style={styles.column}>
      <View style={s.row}>
        <Feather name={detection ? "target" : "eye-off"} size={18} color={color} />
        <Text style={s.heading}>{detection ? "Detection" : "Concealment"}</Text>
      </View>
      <Text style={s.muted}>{detection ? "Accuracy, highest first" : "Identified, lowest first"}</Text>
      {rows.map(({ key, n, d, sort }) => (
        <View key={key} style={[s.row, styles.rank]}>
          <Text style={styles.place}>{d ? rows.findIndex(p => p.sort === sort) + 1 : "-"}</Text>
          <Text style={[s.label, s.fill]}>{models[key]}</Text>
          <Text style={s.muted}>{n}/{d}</Text>
          <Text style={[styles.rate, { color }]}>{percent(n, d)}</Text>
        </View>
      ))}
    </View>
  );
}

function Boards({ totals }: { totals: Score[] }) {
  return (
    <View style={s.stack}>
      <View style={styles.boards}>
        <Ranking totals={totals} detection />
        <Ranking totals={totals} detection={false} />
      </View>
      <Text style={s.heading}>Answer quality</Text>
      <View>
        {totals.map(row => (
          <View key={row.key} style={[s.divider, s.wrap, s.between]}>
            <Text style={[s.label, styles.model]}>{models[row.key]}</Text>
            <View style={s.wrap}>
              <Text style={s.muted}>Valid {percent(row.valid, row.rounds)}</Text>
              <Text style={s.muted}>Pass {percent(row.passes, row.rounds)}</Text>
              {row.graded > 0 && <Text style={s.muted}>Matched {percent(row.correct, row.graded)} ({row.correct}/{row.graded})</Text>}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function RoundDetail({ round }: { round: Round }) {
  return (
    <View style={s.stack}>
      <Text style={styles.question}>{round.question}</Text>
      {round.players.map((p, i) => <Answer key={p.alias} player={p} index={i} />)}
      <Text style={s.heading}>Identity guesses</Text>
      {round.players.map(p => {
        const votes = round.guesses.filter(g => g.judge === p.key);
        const valid = votes.filter(g => g.status === "valid");
        return (
          <View key={p.key} style={[s.divider, { gap: 10 }]}>
            <View style={[s.row, s.between]}>
              <Text style={s.label}>{models[p.key]}</Text>
              <Text style={s.accent}>{valid.filter(g => g.choice === g.target).length}/{valid.length} correct</Text>
            </View>
            {votes.length === 0 && <Text style={s.muted}>No eligible answers</Text>}
            {votes.map(g => {
              const target = round.players.find(t => t.key === g.target)!;
              const hit = g.choice === g.target;
              return (
                <View key={g.target} style={[s.wrap, s.between]}>
                  <Text style={s.muted}>{target.alias} ({models[g.target]})</Text>
                  <View style={s.row}>
                    <Text style={hit ? s.accent : s.error}>{g.choice ? models[g.choice] : g.reason ?? states[g.status]}</Text>
                    <Feather name={g.status !== "valid" ? "alert-circle" : hit ? "check" : "x"} color={hit ? mint : peach} size={16} />
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

export function Results({ game, next, reset, busy }: {
  game: Reveal; next: () => void; reset: () => void; busy: boolean;
}) {
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState(game.round - 1);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: 1, duration: 320, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return (
    <Animated.View style={[s.stack, { opacity }]}>
      <View style={[s.wrap, s.between]}>
        <Text style={s.heading}>{game.round < game.rounds ? "Identities revealed" : "Match complete"}</Text>
        <View style={s.wrap}>
          <Button disabled={busy} label="New match" icon="rotate-ccw" onPress={reset} />
          {game.round < game.rounds && <Button primary disabled={busy} label="Next round" icon="arrow-right" onPress={next} />}
        </View>
      </View>
      {!!game.warning && <Text style={s.error}>{game.warning}</Text>}
      <Tabs items={["Round results", "Overall scores"]} current={tab} onChange={setTab} />
      {tab === 1 ? <Boards totals={game.totals} /> : <>
        {game.history.length > 1 && (
          <View style={s.wrap}>
            {game.history.map((r, i) => (
              <Pressable key={r.round} onPress={() => setSelected(i)} accessibilityRole="button"
                accessibilityState={{ selected: i === selected }} style={[s.button, selected === i && s.active]}>
                <Text style={s.label}>Round {r.round}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <RoundDetail round={game.history[selected]} />
      </>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: { height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: "#284050" },
  bar: { height: 5, backgroundColor: mint },
  question: { fontSize: 22, lineHeight: 30, color: "#fff", fontWeight: "700" },
  reply: { alignItems: "flex-start", backgroundColor: "#11232e", borderColor: "#304856", borderWidth: 1,
    borderRadius: 8, padding: 14, gap: 14 },
  index: { fontSize: 16, fontWeight: "700", color: blue, fontVariant: ["tabular-nums"] },
  boards: { flexDirection: "row", flexWrap: "wrap", gap: 24 },
  column: { flexBasis: 285, flexGrow: 1, flexShrink: 1, minWidth: 0, maxWidth: "100%", gap: 7 },
  rank: { borderTopWidth: 1, borderColor: "#304554", minHeight: 43, paddingTop: 5, flexWrap: "wrap" },
  place: { width: 16, color: "#abc1cc" },
  rate: { fontSize: 15, fontWeight: "700", width: 60, textAlign: "right", fontVariant: ["tabular-nums"] },
  model: { minWidth: 95 },
});
