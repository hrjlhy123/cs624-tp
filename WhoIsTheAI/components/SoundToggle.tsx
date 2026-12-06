import Feather from "@expo/vector-icons/Feather";
import { Pressable, StyleSheet, View } from "react-native";
import { playGameSound, stopGameSound } from "../utils/gameAudio";
import { updateGameSettings, useGameSettings } from "../utils/gameSettings";

export function SoundToggle() {
  const { soundEffects } = useGameSettings();
  const label = soundEffects ? "Mute sound effects" : "Enable sound effects";

  function toggle() {
    updateGameSettings({ soundEffects: !soundEffects });
    if (soundEffects) stopGameSound();
    else playGameSound("confirm");
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={toggle}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <View pointerEvents="none">
        <Feather name={soundEffects ? "volume-2" : "volume-x"} size={21} color="#edf7ff" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#537087",
    backgroundColor: "#122635",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.7 },
});
