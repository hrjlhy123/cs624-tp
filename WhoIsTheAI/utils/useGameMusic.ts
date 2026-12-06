import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { setGameMusic, unlockGameAudio } from "./gameAudio";
import { useGameSettings } from "./gameSettings";

export function useGameMusic() {
  const { backgroundMusic, soundEffects } = useGameSettings();

  useFocusEffect(useCallback(() => {
    const updateMusic = (state: AppStateStatus | null) => {
      setGameMusic(backgroundMusic && state !== "background" && state !== "inactive");
    };
    updateMusic(AppState.currentState);
    const subscription = AppState.addEventListener("change", updateMusic);

    const needsGesture = Platform.OS === "web" && (backgroundMusic || soundEffects);
    if (needsGesture) {
      document.addEventListener("click", unlockGameAudio, true);
      document.addEventListener("keydown", unlockGameAudio, true);
    }
    return () => {
      subscription?.remove();
      if (needsGesture) {
        document.removeEventListener("click", unlockGameAudio, true);
        document.removeEventListener("keydown", unlockGameAudio, true);
      }
      setGameMusic(false);
    };
  }, [backgroundMusic, soundEffects]));
}
