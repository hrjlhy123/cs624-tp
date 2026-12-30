import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { GameBackdrop } from "../components/GameBackdrop";
import { canWatch, localOnly, spectator } from "../utils/who";

export default function App() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = width < 420 || height < 680;
  const [note, setNote] = useState(localOnly);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!canWatch()) return;
    const waiting = "Waiting for the local game server.";
    setNote(waiting);
    const socket = spectator();
    socket.io.reconnection(true).reconnectionAttempts(Infinity).reconnectionDelayMax(8000);
    socket.on("catalog", () => setAvailable(true));
    socket.on("connect_error", () => setNote(socket.active ? waiting : "Local play is disabled on the server."));
    socket.on("disconnect", () => {
      setNote(waiting);
      setAvailable(false);
    });
    socket.connect();
    return () => { socket.disconnect(); };
  }, []);

  return (
    <GameBackdrop>
      <ScrollView
        contentContainerStyle={[
          styles.overlay,
          compact && styles.overlayCompact,
        ]}
      >
        <View style={[styles.panel, compact && styles.panelCompact]}>
          <Text style={[styles.title, compact && styles.titleCompact]}>
            Who is the AI?
          </Text>
          <Text style={styles.subtitle}>Team Members</Text>
          <Text style={styles.authors}>
            Ruojie Hao / Shila Jahanbin / Christian Morris / Zeinep Zhorobekova
          </Text>

          <View style={styles.buttonGroup}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={() => router.push("/lv2/intro")}
            >
              <View style={styles.modeLabel}>
                <Feather name="play" size={18} color="#fff" />
                <Text style={styles.buttonText}>Who Is AI</Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !available }}
              disabled={!available}
              style={({ pressed }) => [styles.secondaryButton, available && styles.local, pressed && styles.pressed]}
              onPress={() => router.push("./who")}
            >
              <View style={styles.modeLabel}>
                <Feather name={available ? "eye" : "lock"} size={18} color={available ? "#76debd" : "#bdc9d7"} />
                <Text style={[styles.buttonText, !available && styles.locked]}>Who Is Who?</Text>
              </View>
              {!available && <Text style={styles.note}>{note}</Text>}
            </Pressable>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => router.push("/lv1/who-is-the-ai")}
            >
              <Text style={styles.secondaryButtonText}>How It Works</Text>
            </Pressable>
            <View style={styles.secondaryRow}>
              <Pressable
                style={styles.smallButton}
                onPress={() => router.push("/lv2/dashboard")}
              >
                <Text style={styles.secondaryButtonText}>Dashboard</Text>
              </Pressable>
              <Pressable
                style={styles.smallButton}
                onPress={() => router.push("/lv2/setting")}
              >
                <Text style={styles.secondaryButtonText}>Settings</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 32,
    backgroundColor: "rgba(3,9,19,0.37)",
  },
  overlayCompact: {
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  panel: {
    width: "100%",
    maxWidth: 520,
    alignItems: "center",
  },
  panelCompact: {
    maxWidth: 380,
  },
  title: {
    fontSize: 34,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 8,
    textAlign: "center",
  },
  titleCompact: {
    fontSize: 28,
  },
  subtitle: {
    fontSize: 16,
    color: "#d8d8d8",
    marginBottom: 4,
  },
  authors: {
    fontSize: 14,
    color: "#c0c0c0",
    marginBottom: 24,
    textAlign: "center",
    lineHeight: 20,
  },
  buttonGroup: {
    width: "100%",
    gap: 10,
  },
  modeLabel: { flexDirection: "row", gap: 9, alignItems: "center", justifyContent: "center" },
  local: { borderColor: "#68cdb4", backgroundColor: "rgba(34,127,109,0.33)" },
  note: { color: "#c2ccdc", textAlign: "center", fontSize: 13, marginTop: 5 },
  pressed: { opacity: 0.76 },
  locked: { color: "#ced8e7" },
  primaryButton: {
    backgroundColor: "#1e90ff",
    paddingVertical: 13,
    paddingHorizontal: 24,
    borderRadius: 8,
    width: "100%",
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.36)",
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    width: "100%",
  },
  secondaryRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  smallButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "bold",
    textAlign: "center",
    fontSize: 16,
  },
  secondaryButtonText: {
    color: "#fff",
    fontWeight: "600",
    textAlign: "center",
    fontSize: 15,
  },
});
