import Feather from "@expo/vector-icons/Feather";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { GameBackdrop } from "../../components/GameBackdrop";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://wita-api.ngrok.io";
const humanColor = "#76debd";
const aiColor = "#ffae9a";
const radius = 49;
const circumference = 2 * Math.PI * radius;

const count = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number)) : 0;
};

function WinRing({ humanShare, total }) {
  const humanLength = humanShare * circumference;
  return (
    <View style={styles.ring}>
      <View aria-hidden style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 120 120">
          <Circle cx={60} cy={60} r={radius} stroke={total ? aiColor : "#344651"} strokeWidth={9} fill="none" />
          {humanShare > 0 && (
            <Circle
              cx={60}
              cy={60}
              r={radius}
              stroke={humanColor}
              strokeWidth={9}
              fill="none"
              strokeDasharray={humanShare < 1 ? [humanLength, circumference] : undefined}
              transform="rotate(-90 60 60)"
            />
          )}
        </Svg>
      </View>
      <Text style={styles.ringValue}>{total}</Text>
      <Text style={styles.ringLabel}>Total games</Text>
    </View>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [request, setRequest] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);

    fetch(`${API_URL}/dashboard`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Dashboard request failed");
        return response.json();
      })
      .then((payload) => {
        if (!payload || typeof payload !== "object" || !("totalGames" in payload)) {
          throw new Error("Invalid dashboard response");
        }
        if (!active) return;
        setStats({
          total: count(payload.totalGames),
          human: count(payload.humanWins),
          ai: count(payload.aiWins),
          average: typeof payload.avgGameTime === "string" && payload.avgGameTime
            ? payload.avgGameTime
            : "-",
        });
      })
      .catch(() => {
        if (active) setError(timedOut ? "The request timed out." : "Could not load game statistics.");
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [request]);

  const refresh = () => {
    if (loading) return;
    setLoading(true);
    setError("");
    setRequest((previous) => previous + 1);
  };

  const wins = stats ? stats.human + stats.ai : 0;
  const humanShare = wins ? stats.human / wins : 0;
  const aiRate = wins ? `${(stats.ai / wins * 100).toFixed(2)}%` : "-";

  return (
    <GameBackdrop>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back Home"
              onPress={() => router.dismissTo("/")}
              style={({ pressed }) => [styles.control, styles.back, pressed && styles.pressed]}
            >
              <Feather name="arrow-left" size={18} color="#98dfed" />
              <Text style={styles.backText}>Back Home</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh statistics"
              accessibilityState={{ disabled: loading, busy: loading }}
              disabled={loading}
              onPress={refresh}
              style={({ pressed }) => [styles.control, styles.refresh, pressed && styles.pressed]}
            >
              {loading
                ? <ActivityIndicator size="small" color="#98dfed" />
                : <Feather name="refresh-cw" size={17} color="#98dfed" />}
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>Dashboard</Text>

            {error ? (
              <View style={styles.status} accessibilityLiveRegion="polite">
                <Text style={styles.error}>{error}</Text>
                <Pressable accessibilityRole="button" onPress={refresh} style={styles.control}>
                  <Text style={styles.backText}>Try Again</Text>
                </Pressable>
              </View>
            ) : null}

            {loading && !stats ? (
              <View style={styles.status} accessibilityLiveRegion="polite">
                <Text style={styles.muted}>Loading statistics...</Text>
              </View>
            ) : null}

            {stats ? (
              <>
                <View style={styles.results}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>Match outcomes</Text>
                  <View style={styles.breakdown}>
                    <WinRing humanShare={humanShare} total={stats.total} />
                    <View style={styles.legend}>
                      {[
                        { label: "Humans", value: stats.human, color: humanColor },
                        { label: "AI", value: stats.ai, color: aiColor },
                      ].map(({ label, value, color }) => (
                        <View key={label} style={styles.legendRow}>
                          <View style={[styles.swatch, { backgroundColor: color }]} />
                          <Text style={styles.legendName}>{label}</Text>
                          <Text style={[styles.legendValue, { color }]}>{value} {value === 1 ? "win" : "wins"}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  <View aria-hidden style={styles.track}>
                    {wins ? (
                      <>
                        {stats.human > 0 && <View style={{ flex: stats.human, backgroundColor: humanColor }} />}
                        {stats.ai > 0 && <View style={{ flex: stats.ai, backgroundColor: aiColor }} />}
                      </>
                    ) : null}
                  </View>
                  {!stats.total ? <Text style={styles.empty}>No completed games yet.</Text> : null}
                </View>

                <View style={styles.metrics}>
                  <View style={styles.metric}>
                    <View style={styles.metricLabel}>
                      <Feather name="cpu" size={16} color={aiColor} />
                      <Text style={styles.metricName}>AI win rate</Text>
                    </View>
                    <Text style={[styles.metricValue, { color: aiColor }]}>{aiRate}</Text>
                  </View>
                  <View style={styles.metric}>
                    <View style={styles.metricLabel}>
                      <Feather name="clock" size={16} color="#98dfed" />
                      <Text style={styles.metricName}>Avg. game time</Text>
                    </View>
                    <Text style={styles.metricValue}>{stats.average}</Text>
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "rgba(7, 15, 22, 0.52)" },
  header: {
    paddingHorizontal: 16,
    backgroundColor: "#0c1720",
    borderBottomWidth: 1,
    borderColor: "#263b47",
  },
  headerContent: {
    width: "100%",
    maxWidth: 720,
    minHeight: 64,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  control: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  back: { paddingLeft: 2 },
  refresh: { width: 44, paddingHorizontal: 0, borderWidth: 1, borderColor: "#304955", backgroundColor: "#12232c" },
  pressed: { backgroundColor: "#203743" },
  backText: { color: "#b4e4ed", fontSize: 14, fontWeight: "700" },
  scroll: { alignItems: "center", paddingHorizontal: 16, paddingTop: 24, paddingBottom: 36 },
  content: { width: "100%", maxWidth: 720 },
  title: { fontSize: 31, fontWeight: "800", color: "#f2f7f8", marginBottom: 18 },
  results: { backgroundColor: "#111f28", borderWidth: 1, borderColor: "#2e4652", borderRadius: 8, padding: 16 },
  sectionTitle: { color: "#e8f3f6", fontSize: 17, fontWeight: "700" },
  breakdown: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 20, paddingVertical: 20 },
  ring: { width: 144, height: 144, alignItems: "center", justifyContent: "center", gap: 3 },
  ringValue: { color: "#f4fbfc", fontSize: 30, fontWeight: "800", fontVariant: ["tabular-nums"] },
  ringLabel: { color: "#b4c9d0", fontSize: 12, textAlign: "center" },
  legend: { flexGrow: 1, flexBasis: 152, minWidth: 132, gap: 12 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 30 },
  swatch: { width: 9, height: 9, borderRadius: 2 },
  legendName: { flex: 1, color: "#e0edf0", fontSize: 15 },
  legendValue: { flexShrink: 1, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  track: { flexDirection: "row", height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: "#30414b" },
  empty: { color: "#b4c9d0", fontSize: 14, textAlign: "center", marginTop: 12 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 12 },
  metric: { flexBasis: 130, flexGrow: 1, minHeight: 94, padding: 13, gap: 8, borderWidth: 1, borderColor: "#2e4652", borderRadius: 8, backgroundColor: "#111f28" },
  metricLabel: { minHeight: 30, flexDirection: "row", alignItems: "center", gap: 7 },
  metricName: { flexShrink: 1, color: "#b4c9d0", fontSize: 13 },
  metricValue: { color: "#f2f7f8", fontSize: 23, fontWeight: "800", fontVariant: ["tabular-nums"] },
  status: { minHeight: 85, alignItems: "center", justifyContent: "center", padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#304955", borderRadius: 8, backgroundColor: "#111f28" },
  error: { color: "#ffc0b3", textAlign: "center", fontSize: 14 },
  muted: { color: "#b4c9d0", fontSize: 14 },
});
