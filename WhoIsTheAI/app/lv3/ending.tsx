import Feather from "@expo/vector-icons/Feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ResultEmblem, type GameResult } from "../../components/ResultEmblem";
import { playGameSound, stopGameSound } from "../../utils/gameAudio";
import { disconnectSocket } from "../../utils/socketRef";

const results = {
  win: {
    title: "You Win!",
    description: "The humans uncovered the hidden AI.",
    accent: "#f8d48a",
    accentPressed: "#ffe8b5",
    ink: "#252017",
    trim: "#786447",
    scrim: "rgba(8, 19, 23, 0.89)",
  },
  lose: {
    title: "AI Wins!",
    description: "The hidden AI survived the vote.",
    accent: "#ffb4a5",
    accentPressed: "#ffd2c8",
    ink: "#342027",
    trim: "#81545d",
    scrim: "rgba(24, 16, 25, 0.91)",
  },
  unknown: {
    title: "Game Over",
    description: "No game result is available.",
    accent: "#c1e5ee",
    accentPressed: "#e2f7fa",
    ink: "#15252a",
    trim: "#4b6a7a",
    scrim: "rgba(8, 19, 23, 0.89)",
  },
};

const confettiColors = ["#ffd887", "#f5a468", "#7fe0c5", "#a6ddf3", "#fff1c1"];
const confetti = Array.from({ length: 22 }, (_, index) => {
  const angle = index * Math.PI * 2 / 22;
  const distance = 82 + (index * 17 % 70);
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * 0.57 + 15,
    rotation: index * 31,
    color: confettiColors[index % confettiColors.length],
  };
});

export default function Ending() {
  const { result } = useLocalSearchParams<{ result?: string }>();
  const [stage, setStage] = useState<GameResult>("unknown");
  const router = useRouter();
  const progress = useRef(new Animated.Value(1)).current;
  const theme = results[stage];

  useEffect(() => {
    setStage(result === "win" || result === "lose" ? result : "unknown");
  }, [result]);

  useEffect(() => {
    disconnectSocket();
    if (stage === "unknown") return;

    let active = true;
    playGameSound(stage);

    const stopMotion = () => {
      progress.stopAnimation();
      progress.setValue(1);
    };
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      if (reduced) stopMotion();
    });

    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!active || reduced) return;
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: stage === "win" ? 1250 : 930,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }).catch(() => {});

    return () => {
      active = false;
      subscription?.remove();
      stopMotion();
      stopGameSound();
    };
  }, [progress, stage]);

  const emblemScale = progress.interpolate({
    inputRange: [0, 0.48, 1],
    outputRange: [0.9, 1.025, 1],
  });
  const confettiOpacity = progress.interpolate({
    inputRange: [0, 0.2, 0.68, 1],
    outputRange: [0, 1, 0.88, 0],
  });
  const scanOpacity = progress.interpolate({
    inputRange: [0, 0.15, 0.65, 1],
    outputRange: [0, 0.8, 0.45, 0],
  });

  return (
    <ImageBackground
      source={require("../../assets/images/background.jpg")}
      style={styles.background}
      blurRadius={1}
    >
      <ScrollView style={{ backgroundColor: theme.scrim }} contentContainerStyle={styles.page}>
        <View style={styles.content}>
          <View aria-hidden={true} pointerEvents="none" style={styles.artwork}>
            <Animated.View style={[styles.emblem, { transform: [{ scale: emblemScale }] }]}>
              <ResultEmblem result={stage} />
            </Animated.View>

            {stage === "win" ? confetti.map((piece, index) => (
              <Animated.View
                key={index}
                style={[styles.confetti, {
                  height: index % 3 === 0 ? 4 : 9,
                  backgroundColor: piece.color,
                  opacity: confettiOpacity,
                  transform: [
                    { translateX: Animated.multiply(progress, piece.x) },
                    { translateY: Animated.multiply(progress, piece.y) },
                    { rotate: `${piece.rotation}deg` },
                  ],
                }]}
              />
            )) : null}

            {stage === "lose" ? (
              <Animated.View style={[styles.scan, {
                borderColor: theme.accent,
                opacity: scanOpacity,
                transform: [{ translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-46, 46],
                }) }],
              }]} />
            ) : null}
          </View>

          <Text accessibilityRole="header" style={[styles.title, { color: theme.accent }]}>
            {theme.title}
          </Text>
          <Text style={styles.description}>{theme.description}</Text>

          <View style={[styles.divider, { borderColor: theme.trim }]} />

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Play Again"
              style={({ pressed, hovered }) => [
                styles.button,
                { backgroundColor: pressed || hovered ? theme.accentPressed : theme.accent },
              ]}
              onPress={() => {
                stopGameSound();
                router.replace("/lv3/loading");
              }}
            >
              <Feather name="rotate-cw" size={17} color={theme.ink} />
              <Text style={[styles.buttonText, { color: theme.ink }]}>Play Again</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back Home"
              style={({ pressed, hovered }) => [
                styles.button,
                styles.secondaryButton,
                { borderColor: pressed || hovered ? theme.accent : theme.trim },
                (pressed || hovered) && styles.secondaryHovered,
              ]}
              onPress={() => {
                stopGameSound();
                disconnectSocket();
                router.dismissTo("/");
              }}
            >
              <Feather name="home" size={17} color="#e8eef0" />
              <Text style={styles.buttonText}>Back Home</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    overflow: "hidden",
  },
  page: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 26,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignItems: "center",
  },
  artwork: {
    width: "100%",
    maxWidth: 350,
    aspectRatio: 326 / 184,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  emblem: {
    ...StyleSheet.absoluteFillObject,
  },
  confetti: {
    position: "absolute",
    width: 4,
    borderRadius: 1,
  },
  scan: {
    position: "absolute",
    width: "64%",
    borderTopWidth: 1,
  },
  title: {
    fontSize: 40,
    fontWeight: "800",
    lineHeight: 49,
    marginTop: 12,
    textAlign: "center",
  },
  description: {
    fontSize: 16,
    lineHeight: 25,
    color: "#d8e1e4",
    marginTop: 8,
    textAlign: "center",
  },
  divider: {
    width: "100%",
    maxWidth: 368,
    marginTop: 24,
    marginBottom: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    width: "100%",
    maxWidth: 368,
  },
  button: {
    flexGrow: 1,
    flexBasis: 170,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  secondaryButton: {
    borderWidth: 1,
    backgroundColor: "rgba(14, 23, 27, 0.48)",
  },
  secondaryHovered: {
    backgroundColor: "rgba(255, 255, 255, 0.09)",
  },
  buttonText: {
    flexShrink: 1,
    color: "#e8eef0",
    fontWeight: "700",
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
});
