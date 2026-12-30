import Feather from "@expo/vector-icons/Feather";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type Icon = ComponentProps<typeof Feather>["name"];
export const mint = "#76debd";
export const peach = "#ffb497";
export const blue = "#98dfed";

export function Button({ label, icon, onPress, disabled, primary, compact }: {
  label: string; icon?: Icon; onPress: () => void; disabled?: boolean; primary?: boolean; compact?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      accessibilityState={{ disabled }} onPress={onPress}
      style={({ pressed }) => [s.button, primary && s.primary, compact && s.icon, (pressed || disabled) && s.dim]}>
      {icon && <Feather name={icon} size={17} color={primary ? "#fff" : blue} />}
      {!compact && <Text style={s.label}>{label}</Text>}
    </Pressable>
  );
}

export function Tabs({ items, current, onChange }: {
  items: [string, string]; current: number; onChange: (index: number) => void;
}) {
  return (
    <View style={s.tabs}>
      {items.map((name, i) => (
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: current === i }}
          onPress={() => onChange(i)} style={[s.tab, current === i && s.active]}>
          <Text style={current === i ? s.label : s.muted}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  stack: { gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  fill: { flex: 1, minWidth: 0 },
  between: { justifyContent: "space-between" },
  title: { fontSize: 30, fontWeight: "800", color: "#f5faff", flexShrink: 1 },
  heading: { fontSize: 18, fontWeight: "700", color: "#eff9ff", flexShrink: 1 },
  label: { fontSize: 15, fontWeight: "600", color: "#f0fbff", flexShrink: 1 },
  body: { fontSize: 16, color: "#e9f3fa", lineHeight: 23 },
  muted: { fontSize: 14, color: "#bbcfda", lineHeight: 20, flexShrink: 1 },
  accent: { fontSize: 14, fontWeight: "700", color: mint, flexShrink: 1 },
  error: { color: peach, lineHeight: 21, fontSize: 14 },
  button: { minHeight: 44, gap: 8, paddingHorizontal: 14, paddingVertical: 8,
    flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 8,
    borderWidth: 1, backgroundColor: "#122532", borderColor: "#405667" },
  icon: { width: 44, paddingHorizontal: 0 },
  primary: { minHeight: 50, backgroundColor: "#1178de", borderColor: "#429dff" },
  dim: { opacity: 0.55 },
  divider: { paddingVertical: 14, borderTopWidth: 1, borderTopColor: "#304554" },
  tabs: { flexDirection: "row", gap: 4, borderRadius: 8, padding: 4, backgroundColor: "#0a1720", borderWidth: 1, borderColor: "#304554" },
  tab: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 39, borderRadius: 5 },
  active: { backgroundColor: "#25455d" },
});
