import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GameBackdrop } from "../components/GameBackdrop";
import { SoundToggle } from "../components/SoundToggle";
import { Button, s } from "../components/who/Controls";
import { Setup } from "../components/who/Setup";
import { Results, Watching } from "../components/who/Stage";
import { playGameSound } from "../utils/gameAudio";
import { useGameMusic } from "../utils/useGameMusic";
import { canWatch, localOnly, roster, spectator, type Catalog, type Config, type Game } from "../utils/who";

export default function WhoIsWho() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [local, setLocal] = useState(false);
  const [config, update] = useState<Config>({ models: roster, strategy: "normal", overrides: {}, rounds: 1, bank: "mixed" });
  const [catalog, setCatalog] = useState<Catalog>();
  const [game, setGame] = useState<Game>({ phase: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connection = useRef<ReturnType<typeof spectator> | null>(null);
  const scroll = useRef<ScrollView>(null);
  useGameMusic();

  useFocusEffect(useCallback(() => {
    if (!canWatch()) return;
    setLocal(true);
    setError("");
    const socket = spectator();
    connection.current = socket;
    const disconnected = () => {
      setError("Local server unavailable. Check that local play is enabled.");
      setCatalog(undefined);
      setBusy(false);
      setGame({ phase: "idle" });
    };
    socket.on("catalog", (info: Catalog) => {
      setCatalog(info);
      setError(info.error ?? "");
      update(c => {
        const overrides = { ...c.overrides };
        for (const key of info.missing) delete overrides[key];
        return { ...c, overrides, models: c.models.filter(key => !info.missing.includes(key)) };
      });
    });
    socket.on("state", (state: Game) => {
      setGame(state);
      setBusy(false);
      if (state.phase === "idle") socket.emit("catalog");
    });
    socket.on("unavailable", (message: string) => {
      setError(message);
      setBusy(false);
    });
    socket.on("disconnect", disconnected);
    socket.on("connect_error", disconnected);
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      connection.current = null;
    };
  }, []));

  useEffect(() => {
    if (game.phase !== "guessing") scroll.current?.scrollTo({ y: 0, animated: false });
    if (game.phase === "reveal") playGameSound("win");
    else if (game.phase !== "idle") playGameSound("phase");
  }, [game.phase]);

  function start() {
    if (busy || !connection.current?.connected) return;
    setBusy(true);
    setError("");
    playGameSound("confirm");
    connection.current.emit("start", config);
  }

  function control(action: string) {
    if (busy || !connection.current?.connected) return;
    if (action === "cancel" || action === "next") setBusy(true);
    connection.current.emit("control", action);
  }

  return (
    <GameBackdrop>
      <View style={styles.screen}>
        <View style={[s.row, s.between, styles.header]}>
          <Button icon="arrow-left" label="Back Home" onPress={() => router.dismissTo("/")} />
          <SoundToggle />
        </View>
        <ScrollView ref={scroll} contentContainerStyle={styles.scroll}>
          <View style={[s.stack, styles.content, width < 400 && styles.narrow]}>
            <View style={[s.wrap, s.between]}>
              <Text accessibilityRole="header" style={s.title}>Who Is Who?</Text>
              {game.phase !== "idle" && <Text style={s.accent}>Round {game.round} / {game.rounds}</Text>}
            </View>
            {!local && <Text style={s.muted}>{localOnly}</Text>}
            {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            {local && !catalog && !error && <Text style={s.muted}>Checking local models...</Text>}
            {local && (!!error || !!catalog?.missing.length) && game.phase === "idle" &&
              <Button label="Check again" icon="refresh-cw" onPress={() => {
                const socket = connection.current;
                setError("");
                if (socket?.connected) socket.emit("catalog");
                else socket?.connect();
              }} />}
            {catalog && game.phase === "idle" &&
              <Setup config={config} catalog={catalog} update={update} start={start} busy={busy} />}
            {(game.phase === "answering" || game.phase === "guessing") &&
              <Watching game={game} control={control} busy={busy} />}
            {game.phase === "reveal" &&
              <Results game={game} busy={busy} next={() => control("next")} reset={() => {
                if (game.round < game.rounds) control("cancel");
                else {
                  setGame({ phase: "idle" });
                  connection.current?.emit("catalog");
                }
              }} />}
          </View>
        </ScrollView>
      </View>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "rgba(5,13,22,0.56)" },
  header: { width: "100%", maxWidth: 820, alignSelf: "center", paddingHorizontal: 16, minHeight: 68 },
  scroll: { alignItems: "center", paddingHorizontal: 10, paddingBottom: 32 },
  content: { width: "100%", maxWidth: 810, padding: 24, borderRadius: 8, backgroundColor: "rgba(9,21,30,0.95)" },
  narrow: { padding: 14 },
});
