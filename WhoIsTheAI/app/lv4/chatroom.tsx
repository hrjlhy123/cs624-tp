import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { GameBackdrop } from "../../components/GameBackdrop";
import { SoundToggle } from "../../components/SoundToggle";
import { playGameSound, stopGameSound } from "../../utils/gameAudio";
import { useGameSettings } from "../../utils/gameSettings";
import { disconnectSocket, getSocket } from "../../utils/socketRef";
import { useGameMusic } from "../../utils/useGameMusic";

type ChatMessage = {
  name: string;
  text: string;
};

export default function Chatroom() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const settings = useGameSettings();
  useGameMusic();
  const compact = settings.compactMode || width < 420 || height < 720;
  const [question, setQuestion] = useState("Waiting for the next question...");
  const [chatList, setChatList] = useState<ChatMessage[]>([]);
  const chatListRef = useRef<ChatMessage[]>([]);
  const [voteOptions, setVoteOptions] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerLength = useRef(0);
  const [phase, setPhase] = useState<"qa" | "vote">("qa");
  const [isEliminated, setIsEliminated] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [connected, setConnected] = useState(() => getSocket()?.connected ?? false);
  const [roundClosed, setRoundClosed] = useState(false);
  const hasAnswered = useRef(false);
  const hasVoted = useRef(false);
  const hasEliminated = useRef(false);
  const votingDisabled = !connected || hasVoted.current || hasEliminated.current || roundClosed;

  const clearAnswers = () => {
    chatListRef.current = [];
    setChatList([]);
    setVoteOptions([]);
  };

  const handleChat = (data: ChatMessage) => {
    if (!data || typeof data.name !== "string") return;

    const next = [...chatListRef.current, {
      name: data.name,
      text: typeof data.text === "string" ? data.text : "",
    }];
    chatListRef.current = next;
    setChatList(next);
  };

  const submitAnswer = () => {
    const socket = getSocket();
    const answer = message.trim();
    if (!socket?.connected || hasEliminated.current || hasAnswered.current || !answer) {
      return;
    }

    hasAnswered.current = true;
    socket.emit("answer", answer);
    setMessage("");
    setStatusText("Answer submitted");
    playGameSound("confirm");
  };

  const vote = (target: string) => {
    const socket = getSocket();
    if (!socket?.connected || hasVoted.current || hasEliminated.current || roundClosed) return;

    hasVoted.current = true;
    socket.emit("vote", { vote: target });
    setSelectedVote(target);
    setStatusText(`Voted for ${target}`);
    playGameSound("confirm");
  };

  const renderPhase = () => {
    if (phase === "qa") {
      return (
        <>
          <Text style={styles.label}>Question</Text>
          <Text style={[styles.question, compact && styles.questionCompact]}>
            {question}
          </Text>

          <Text style={styles.label}>Answers</Text>
          <ScrollView
            style={[styles.answerList, compact && styles.answerListCompact]}
          >
            {chatList.length ? (
              chatList.map((chat, index) => (
                <Text key={`${chat.name}-${index}`} style={styles.answer}>
                  {chat.name}: {chat.text || "(blank)"}
                </Text>
              ))
            ) : (
              <Text style={styles.emptyText}>Waiting for answers...</Text>
            )}
          </ScrollView>

          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder={
              hasEliminated.current ? "You are eliminated." : "Type your answer"
            }
            placeholderTextColor="#aaa"
            style={styles.input}
            editable={connected && !hasEliminated.current && !hasAnswered.current}
            autoFocus={connected && settings.autoFocusAnswer && !hasEliminated.current}
            returnKeyType="done"
            onSubmitEditing={submitAnswer}
          />
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.answerButton,
              (pressed || !connected || !message.trim() || hasAnswered.current || hasEliminated.current) &&
                styles.buttonDisabled,
            ]}
            onPress={submitAnswer}
            disabled={
              !connected || !message.trim() || hasAnswered.current || hasEliminated.current
            }
          >
            <Text style={styles.answerButtonText}>
              {hasAnswered.current ? "Submitted" : "Submit"}
            </Text>
          </Pressable>
        </>
      );
    }

    return (
      <>
        <Text style={styles.label}>Vote</Text>
        <View style={styles.voteList}>
          {voteOptions.length ? (
            voteOptions.map((player) => (
              <Pressable
                key={player}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedVote === player }}
                onPress={() => vote(player)}
                disabled={votingDisabled}
                style={({ pressed }) => [
                  styles.voteButton,
                  (pressed || (votingDisabled && selectedVote !== player)) &&
                    styles.buttonDisabled,
                  selectedVote === player && styles.voteSelected,
                ]}
              >
                <Text style={styles.voteButtonText}>{player}</Text>
              </Pressable>
            ))
          ) : (
            <Text style={styles.emptyText}>No answers to vote on.</Text>
          )}
        </View>
      </>
    );
  };

  useEffect(() => {
    const socket = getSocket();
    if (!socket) {
      setStatusText("Game connection is missing. Return to loading first.");
      return;
    }

    const handleQuestion = (nextQuestion: string) => {
      if (typeof nextQuestion === "string" && nextQuestion.trim()) {
        setQuestion(nextQuestion);
      }
    };

    const handleCountdown = (seconds: number | null) => {
      if (seconds === null) timerLength.current = 0;
      else timerLength.current = Math.max(timerLength.current, seconds);
      setCountdown(seconds);
    };

    const handleCountdownComplete = (result: string | null) => {
      timerLength.current = 0;
      setCountdown(null);
      if (result === "end") {
        return;
      }

      if (result === "vote") {
        const options = Array.from(
          new Set(chatListRef.current.map((chat) => chat.name))
        );
        setVoteOptions(options);
        socket.emit("vote");
        setPhase("vote");
        setStatusText("");
        playGameSound("phase");
        return;
      }

      clearAnswers();
      setPhase("qa");
      setStatusText("");
      setQuestion("Waiting for the next question...");
      setSelectedVote(null);
      setRoundClosed(false);
      setMessage("");
      hasAnswered.current = false;
      hasVoted.current = false;
      socket.emit("question");
      playGameSound("phase");
    };

    const handleBallot = (options: string[]) => setVoteOptions(options);
    const handleRejection = () => {
      hasVoted.current = false;
      setSelectedVote(null);
      setStatusText("Vote unavailable. Choose another player.");
    };
    const handleUnavailable = () => {
      setConnected(false);
      setStatusText("Game unavailable. Return to the lobby.");
    };
    const handleVoteResult = () => {
      setRoundClosed(true);
      setStatusText("Vote counted");
    };

    const handleEliminated = () => {
      hasEliminated.current = true;
      setIsEliminated(true);
      setStatusText("You were eliminated.");
    };

    const handleGameOver = (resultObj: { result?: string } | null) => {
      router.replace({
        pathname: "/lv3/ending",
        params: { result: resultObj?.result ?? "" },
      });
    };

    const handleDisconnect = () => {
      setConnected(false);
      setCountdown(null);
      setStatusText("Game connection lost. Return to the lobby to rejoin.");
    };

    socket.on("question", handleQuestion);
    socket.on("answer", handleChat);
    socket.on("countdown", handleCountdown);
    socket.on("countdown complete", handleCountdownComplete);
    socket.on("vote result", handleVoteResult);
    socket.on("ballot", handleBallot);
    socket.on("vote rejected", handleRejection);
    socket.on("game unavailable", handleUnavailable);
    socket.on("eliminated", handleEliminated);
    socket.on("gg", handleGameOver);
    socket.on("disconnect", handleDisconnect);
    if (socket.connected) socket.emit("question");
    else handleDisconnect();

    return () => {
      socket.off("question", handleQuestion);
      socket.off("answer", handleChat);
      socket.off("countdown", handleCountdown);
      socket.off("countdown complete", handleCountdownComplete);
      socket.off("vote result", handleVoteResult);
      socket.off("ballot", handleBallot);
      socket.off("vote rejected", handleRejection);
      socket.off("game unavailable", handleUnavailable);
      socket.off("eliminated", handleEliminated);
      socket.off("gg", handleGameOver);
      socket.off("disconnect", handleDisconnect);
      stopGameSound();
      disconnectSocket();
    };
  }, [router]);

  return (
    <GameBackdrop>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.overlayWrapper,
            compact && styles.overlayWrapperCompact,
          ]}
        >
          <View style={[styles.overlay, compact && styles.overlayCompact]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact]}>
                {phase === "qa" ? "Answer Round" : "Voting Round"}
              </Text>
              <SoundToggle />
            </View>
            {settings.showCountdown && countdown !== null && connected ? (
              <View style={styles.timer}>
                <Text style={[styles.countdown, countdown <= 10 && styles.timerUrgent]}>{countdown}s</Text>
                <View style={styles.timerTrack}>
                  <View style={[styles.timerFill, { width: `${100 * countdown / Math.max(1, timerLength.current)}%` }, countdown <= 10 && styles.timerFillUrgent]} />
                </View>
              </View>
            ) : null}
            {isEliminated || statusText ? (
              <Text accessibilityLiveRegion="polite" style={styles.statusText}>{statusText || "You were eliminated."}</Text>
            ) : null}
            {connected ? renderPhase() : (
              <Pressable accessibilityRole="button" onPress={() => router.replace("/lv3/loading")} style={styles.answerButton}>
                <Text style={styles.answerButtonText}>Back to Lobby</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
  },
  overlayWrapper: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.58)",
  },
  overlayWrapperCompact: {
    padding: 12,
  },
  overlay: {
    width: "100%",
    maxWidth: 720,
    alignItems: "center",
  },
  overlayCompact: {
    maxWidth: 520,
  },
  header: {
    width: "100%",
    maxWidth: 520,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  title: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: "bold",
    color: "#fff",
  },
  titleCompact: {
    fontSize: 22,
  },
  countdown: {
    fontSize: 24,
    color: "#a7e8ff",
    fontWeight: "bold",
    minWidth: 52,
    fontVariant: ["tabular-nums"],
  },
  timer: { width: "100%", maxWidth: 520, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  timerTrack: { flex: 1, height: 5, borderRadius: 4, backgroundColor: "#314554", overflow: "hidden" },
  timerFill: { height: "100%", backgroundColor: "#63d6ef" },
  timerUrgent: { color: "#ffad9c" },
  timerFillUrgent: { backgroundColor: "#ff947f" },
  statusText: {
    color: "#d6ecff",
    fontSize: 14,
    marginBottom: 10,
    textAlign: "center",
  },
  label: {
    fontSize: 18,
    fontWeight: "600",
    color: "#54d8ff",
    marginBottom: 6,
    marginTop: 10,
  },
  question: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginBottom: 12,
    lineHeight: 28,
  },
  questionCompact: {
    fontSize: 18,
    lineHeight: 25,
  },
  answerList: {
    maxHeight: 220,
    width: "100%",
    paddingHorizontal: 10,
    marginBottom: 18,
  },
  answerListCompact: {
    maxHeight: 150,
  },
  answer: {
    fontSize: 15,
    color: "#eee",
    textAlign: "center",
    paddingVertical: 4,
  },
  emptyText: {
    color: "#d8d8d8",
    fontSize: 15,
    textAlign: "center",
    paddingVertical: 10,
  },
  input: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#1f1f1f",
    color: "#fff",
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderRadius: 8,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#555",
    marginBottom: 10,
    alignSelf: "center",
  },
  answerButton: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#1e90ff",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  answerButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  voteList: {
    width: "100%",
    maxWidth: 420,
    gap: 8,
  },
  voteButton: {
    backgroundColor: "#1e90ff",
    borderWidth: 1,
    borderColor: "transparent",
    paddingVertical: 11,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  voteSelected: { backgroundColor: "#104f44", borderColor: "#7ce3b4" },
  buttonDisabled: {
    opacity: 0.55,
  },
  voteButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
});
