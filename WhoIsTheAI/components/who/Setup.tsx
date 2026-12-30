import Feather from "@expo/vector-icons/Feather";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { models, roster, strategies, type Catalog, type Config, type Key, type Strategy } from "../../utils/who";
import { Button, Tabs, blue, mint, s } from "./Controls";

export function Setup({ config, catalog, update, start, busy }: {
  config: Config; catalog: Catalog; update: (cfg: Config) => void; start: () => void; busy: boolean;
}) {
  const { width } = useWindowDimensions();
  const [editing, setEditing] = useState<Key | "all" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const { strategy, overrides, rounds } = config;
  const selected = config.models;
  const options = Object.keys(strategies) as Strategy[];
  const current = editing === "all" ? strategy : editing ? overrides[editing] : undefined;
  const exceptions = Object.keys(overrides).length;

  function toggle(key: Key) {
    const next = { ...overrides };
    delete next[key];
    update({ ...config, overrides: next, models: selected.includes(key)
      ? selected.filter(k => k !== key) : [...selected, key] });
  }

  function choose(value?: Strategy) {
    if (editing === "all" && value) update({ ...config, strategy: value, overrides: {} });
    else if (editing && editing !== "all") {
      const next = { ...overrides };
      if (!value || value === strategy) delete next[editing];
      else next[editing] = value;
      update({ ...config, overrides: next });
    }
    setEditing(null);
  }

  function selector(target: Key | "all") {
    const isAll = target === "all";
    return (
      <Pressable onPress={() => setEditing(target)} accessibilityRole="button"
        style={({ pressed }) => [s.row, s.between, styles.selector, pressed && s.dim]}>
        <Text style={s.label}>{isAll ? "All models" : models[target]}</Text>
        <View style={[s.row, styles.choice]}>
          <Text style={isAll || overrides[target] ? s.accent : s.muted}>
            {strategies[isAll ? strategy : overrides[target] ?? strategy]}
          </Text>
          <Feather name="chevron-down" size={17} color={blue} />
        </View>
      </Pressable>
    );
  }

  return (
    <View style={s.stack}>
      <View style={[s.row, s.between]}>
        <Text style={s.heading}>Models</Text>
        <Text style={selected.length < 3 ? s.error : s.accent}>
          {selected.length < 3 ? "Minimum 3 models" : selected.length + " selected"}
        </Text>
      </View>
      <View style={s.wrap}>
        {roster.map(key => {
          const checked = selected.includes(key);
          const missing = catalog.missing.includes(key);
          return (
            <Pressable key={key} accessibilityRole="checkbox" disabled={missing || busy}
              accessibilityState={{ checked, disabled: missing || busy }} onPress={() => toggle(key)}
              style={({ pressed }) => [styles.model, { width: width < 370 ? "100%" : width < 720 ? "48%" : "23.7%" },
                checked && !missing && styles.selected, (pressed || missing) && s.dim]}>
              <Feather name={checked && !missing ? "check-square" : "square"} color={checked && !missing ? mint : blue} size={18} />
              <View style={s.fill}>
                <Text style={s.label}>{models[key]}</Text>
                {missing && <Text style={s.error}>Not installed</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={[s.wrap, s.between, s.divider]}>
        <View style={styles.bank}>
          <Text style={s.label}>Question bank</Text>
          <Tabs items={["Mixed", "Classic"]} current={config.bank === "mixed" ? 0 : 1}
            onChange={i => update({ ...config, bank: i ? "classic" : "mixed" })} />
        </View>
        <View style={styles.rounds}>
          <Text style={s.label}>Rounds</Text>
          <View style={s.row}>
            <Button compact icon="minus" label="Fewer rounds" disabled={rounds <= 1} onPress={() => update({ ...config, rounds: rounds - 1 })} />
            <Text style={[s.heading, styles.number]}>{rounds}</Text>
            <Button compact icon="plus" label="More rounds" disabled={rounds >= 10} onPress={() => update({ ...config, rounds: rounds + 1 })} />
          </View>
        </View>
      </View>
      <Text style={s.heading}>Concealment strategy</Text>
      <View>
        {selector("all")}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
          style={[s.row, styles.expand]}>
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={17} color={blue} />
          <Text style={[s.label, { color: blue }]}>Per-model strategies{exceptions ? " (" + exceptions + ")" : ""}</Text>
        </Pressable>
        {expanded && selected.map(key => <View key={key}>{selector(key)}</View>)}
      </View>
      <Button primary label={busy ? "Starting..." : "Start match"} icon="play" onPress={start}
        disabled={busy || selected.length < 3 || !!catalog.error || selected.some(k => catalog.missing.includes(k))} />
      <Modal transparent visible={!!editing} animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.shade}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setEditing(null)} accessibilityLabel="Dismiss" />
          <View style={styles.menu}>
            <View style={[s.row, s.between]}>
              <Text style={s.heading}>{editing && editing !== "all" ? models[editing] : "All models"}</Text>
              <Button icon="x" label="Close" compact onPress={() => setEditing(null)} />
            </View>
            <ScrollView>
              {editing !== "all" && (
                <Pressable accessibilityRole="button" onPress={() => choose()} style={styles.option}>
                  <Text style={s.muted}>Use default ({strategies[strategy]})</Text>
                </Pressable>
              )}
              {options.map(value => (
                <Pressable key={value} accessibilityRole="button" onPress={() => choose(value)}
                  style={({ pressed }) => [s.row, s.between, styles.option, pressed && s.active]}>
                  <Text style={value === current ? s.accent : s.label}>{strategies[value]}</Text>
                  {value === current && <Feather name="check" size={17} color={mint} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  model: { minHeight: 48, flexDirection: "row", gap: 9, padding: 11, alignItems: "center", borderWidth: 1,
    borderColor: "#435664", borderRadius: 8, backgroundColor: "#112330" },
  selected: { backgroundColor: "#14332f", borderColor: "#418e7c" },
  bank: { flexGrow: 1, flexBasis: 235, gap: 8, maxWidth: 340 },
  rounds: { gap: 10 },
  number: { width: 32, textAlign: "center" },
  selector: { minHeight: 50, paddingHorizontal: 12, backgroundColor: "#122532", borderWidth: 1,
    borderColor: "#354c5e", borderRadius: 8, marginBottom: 6 },
  choice: { flexShrink: 1 },
  expand: { minHeight: 44 },
  shade: { flex: 1, backgroundColor: "rgba(0,5,13,0.76)", padding: 16, alignItems: "center", justifyContent: "center" },
  menu: { width: "100%", maxWidth: 380, maxHeight: "90%", borderWidth: 1, borderRadius: 8,
    borderColor: "#435f73", padding: 16, gap: 12, backgroundColor: "#0f202e" },
  option: { minHeight: 46, paddingHorizontal: 8, justifyContent: "space-between", flexDirection: "row",
    alignItems: "center", borderTopWidth: 1, borderColor: "#263e51" },
});
