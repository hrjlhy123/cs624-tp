import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { GameBackdrop } from "../../components/GameBackdrop";
import { SoundToggle } from "../../components/SoundToggle";
import { playGameSound, stopGameSound } from "../../utils/gameAudio";
import { useGameSettings } from "../../utils/gameSettings";
import { disconnectSocket, getSocket, initSocket } from "../../utils/socketRef";
import { useGameMusic } from "../../utils/useGameMusic";

type Player = {
  name: string;
  ready: boolean;
};

export default function Loading() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const settings = useGameSettings();
  useGameMusic();
  const compact = settings.compactMode || width < 420 || height < 680;
  const readyRef = useRef(false);
  const enteringGame = useRef(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [rules, setRules] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isReadySent, setIsReadySent] = useState(false);
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    const socket = initSocket();

    const updateConnected = () => {
      setIsConnected(socket.connected);
      setConnectionError("");
      socket.emit("playerlist");
    };

    const handleConnectError = () => {
      setIsConnected(false);
      setConnectionError("Unable to connect to the game server.");
    };

    const resetReady = () => {
      readyRef.current = false;
      setIsReadySent(false);
    };
    const handleDisconnect = () => {
      resetReady();
      setIsConnected(false);
      setCountdown(null);
      setPlayers([]);
    };

    const handlePlayers = (playerList: Player[]) => {
      const list = Array.isArray(playerList) ? playerList : [];
      const humanPlayers = list.filter((player) => typeof player?.name === "string" && player.name !== "AI");
      setPlayers(humanPlayers);
    };
    const handleRules = ({ self, tie }: { self: boolean; tie: "none" | "single" | "all" }) => {
      const ties = { none: "No elimination on ties", single: "One random leader out", all: "All leaders out" };
      setRules([self ? "Self-votes allowed" : "No self-votes", ties[tie]].join(" / "));
    };

    const handleCountdownComplete = (phase: string | null) => {
      if (phase != null || !readyRef.current || enteringGame.current) return;
      enteringGame.current = true;
      playGameSound("phase");
      router.replace("/lv4/chatroom");
    };

    socket.on("connect", updateConnected);
    socket.on("ready reset", resetReady);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);
    socket.on("players", handlePlayers);
    socket.on("room rules", handleRules);
    socket.on("countdown", setCountdown);
    socket.on("countdown complete", handleCountdownComplete);

    if (socket.connected) {
      updateConnected();
    } else {
      socket.connect();
    }

    return () => {
      socket.off("connect", updateConnected);
      socket.off("ready reset", resetReady);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.off("players", handlePlayers);
      socket.off("room rules", handleRules);
      socket.off("countdown", setCountdown);
      socket.off("countdown complete", handleCountdownComplete);
      if (!enteringGame.current) disconnectSocket();
    };
  }, [router]);

  const markReady = () => {
    const socket = getSocket();
    if (!socket?.connected || readyRef.current) return;
    readyRef.current = true;
    socket.emit("ready");
    setIsReadySent(true);
    playGameSound("confirm");
  };

  const readyCount = players.filter((player) => player.ready).length;

  return (
    <GameBackdrop>
      <ScrollView contentContainerStyle={styles.overlayWrapper}>
        <View style={[styles.overlay, compact && styles.overlayCompact]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact]}>
              Lobby
            </Text>
            <SoundToggle />
          </View>
          <Text style={styles.statusText}>
            {isConnected ? "Connected" : connectionError ? "Disconnected" : "Connecting..."}
          </Text>
          {connectionError ? (
            <Text style={styles.errorText}>{connectionError}</Text>
          ) : null}

          {rules ? <Text style={styles.statusText}>{rules}</Text> : null}
          <Text style={styles.subtitle}>Players {players.length ? `(${readyCount}/${players.length} ready)` : ""}</Text>
          <ScrollView style={styles.playerList} nestedScrollEnabled>
            {players.length ? (
              players.map((player) => (
                <View key={player.name} style={styles.playerRow}>
                  <Text style={styles.player}>{player.name}</Text>
                  <Text style={[styles.playerState, player.ready && styles.readyText]}>
                    {player.ready ? "Ready" : "Waiting"}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>Waiting for players...</Text>
            )}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              (pressed || !isConnected || isReadySent) && styles.buttonDisabled,
            ]}
            onPress={markReady}
            disabled={!isConnected || isReadySent}
          >
            <Text style={styles.buttonText}>
              {isReadySent ? "Ready" : "I'm Ready"}
            </Text>
          </Pressable>

          {settings.showCountdown && countdown !== null ? (
            <Text style={styles.countdown}>{countdown}</Text>
          ) : null}
          {connectionError ? (
            <Pressable accessibilityRole="button" style={styles.textButton} onPress={() => {
              setConnectionError("");
              getSocket()?.connect();
            }}>
              <Text style={styles.buttonText}>Retry Connection</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" style={styles.textButton} onPress={() => {
            stopGameSound();
            router.dismissTo("/");
          }}>
            <Text style={styles.buttonText}>Back Home</Text>
          </Pressable>
        </View>
      </ScrollView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  overlayWrapper: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
    backgroundColor: "rgba(0, 0, 0, 0.22)",
  },
  overlay: {
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    borderRadius: 12,
    padding: 24,
    maxWidth: 620,
    width: "100%",
    alignItems: "center",
  },
  overlayCompact: {
    padding: 18,
  },
  header: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  title: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: "900",
    color: "#fff",
  },
  titleCompact: {
    fontSize: 22,
  },
  statusText: {
    color: "#bde0ff",
    fontSize: 14,
    marginBottom: 10,
  },
  errorText: {
    color: "#ffd1d1",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 8,
  },
  playerList: {
    width: "100%",
    maxHeight: 220,
    marginBottom: 18,
  },
  player: {
    flex: 1,
    fontSize: 16,
    color: "#f0f0f0",
  },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: "#344854",
  },
  playerState: { color: "#c4cbd2", fontSize: 14, fontWeight: "600" },
  readyText: { color: "#8ce9bd" },
  emptyText: {
    fontSize: 15,
    color: "#cfcfcf",
    textAlign: "center",
    paddingVertical: 12,
  },
  button: {
    backgroundColor: "#1e90ff",
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    marginTop: 8,
    minWidth: 180,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  textButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, marginTop: 6 },
  buttonText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 16,
    textAlign: "center",
  },
  countdown: {
    marginTop: 20,
    fontSize: 32,
    color: "#ff5c5c",
    fontWeight: "bold",
  },
});
