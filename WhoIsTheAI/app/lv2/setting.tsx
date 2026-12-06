import { useRouter } from "expo-router";
import {
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  defaultSettings,
  useGameSettings,
  updateGameSettings,
} from "../../utils/gameSettings";

const controls = [
  { key: "soundEffects", label: "Sound effects" },
  { key: "backgroundMusic", label: "Background music" },
  { key: "autoFocusAnswer", label: "Answer focus", hint: "Focus input on each round" },
  { key: "showCountdown", label: "Countdown", hint: "Show round timer" },
  { key: "compactMode", label: "Compact layout", hint: "Use tighter game spacing" },
] as const;

export default function Setting() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = width < 420 || height < 680;
  const settings = useGameSettings();

  return (
    <ImageBackground
      source={require("../../assets/images/background.jpg")}
      style={styles.background}
      blurRadius={2}
    >
      <ScrollView
        contentContainerStyle={[
          styles.overlayWrapper,
          compact && styles.overlayWrapperCompact,
        ]}
      >
        <View style={[styles.overlay, compact && styles.overlayCompact]}>
          <Text style={[styles.title, compact && styles.titleCompact]}>
            Settings
          </Text>

          <View style={styles.section}>
            {controls.map((control) => (
              <View key={control.key} style={styles.settingRow}>
                <View style={styles.settingCopy}>
                  <Text style={styles.settingLabel}>{control.label}</Text>
                  {"hint" in control ? (
                    <Text style={styles.settingHint}>{control.hint}</Text>
                  ) : null}
                </View>
                <Switch
                  accessibilityLabel={control.label}
                  value={settings[control.key]}
                  onValueChange={(value) => updateGameSettings({ [control.key]: value })}
                  trackColor={{ false: "#555", true: "#5caeff" }}
                  thumbColor={settings[control.key] ? "#fff" : "#ddd"}
                />
              </View>
            ))}
          </View>

          <View style={styles.buttonRow}>
            <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => updateGameSettings(defaultSettings)}>
              <Text style={styles.secondaryButtonText}>Reset</Text>
            </Pressable>
            <Pressable
              style={styles.button}
              onPress={() => router.push("/lv2/intro")}
            >
              <Text style={styles.buttonText}>Start Game</Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.homeButton}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.homeButtonText}>Back Home</Text>
          </Pressable>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  overlayWrapper: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "rgba(0, 0, 0, 0.28)",
  },
  overlayWrapperCompact: {
    padding: 16,
  },
  overlay: {
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    borderRadius: 12,
    padding: 24,
    width: "100%",
    maxWidth: 560,
    alignItems: "center",
  },
  overlayCompact: {
    padding: 18,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 20,
  },
  titleCompact: {
    fontSize: 24,
  },
  section: {
    width: "100%",
    gap: 12,
    marginBottom: 20,
  },
  settingRow: {
    width: "100%",
    minHeight: 64,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.07)",
    gap: 12,
  },
  settingCopy: {
    flex: 1,
  },
  settingLabel: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  settingHint: {
    color: "#cfcfcf",
    fontSize: 13,
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  button: {
    flex: 1,
    backgroundColor: "#1e90ff",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
    textAlign: "center",
  },
  secondaryButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
    textAlign: "center",
  },
  homeButton: {
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  homeButtonText: {
    color: "#d8d8d8",
    fontSize: 14,
    fontWeight: "600",
  },
});
