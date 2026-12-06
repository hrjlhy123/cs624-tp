import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { AppState } from "react-native";
import { gameAudioAssets, type GameSound } from "./gameAudioAssets";
import { getGameSettings } from "./gameSettings";

let music: AudioPlayer | undefined;
let effect: AudioPlayer | undefined;

export function unlockGameAudio() {
  // Native playback can start without an initial browser gesture.
}

export function stopGameSound() {
  effect?.remove();
  effect = undefined;
}

export function playGameSound(sound: GameSound) {
  if (!getGameSettings().soundEffects || AppState.currentState === "background" || AppState.currentState === "inactive") return;
  try {
    stopGameSound();
    effect = createAudioPlayer(gameAudioAssets[sound]);
    effect.volume = 0.42;
    effect.play();
  } catch {
    stopGameSound();
  }
}

export function setGameMusic(playing: boolean) {
  if (!playing) {
    music?.remove();
    music = undefined;
    return;
  }

  if (music) return;
  try {
    music = createAudioPlayer(gameAudioAssets.music);
    music.loop = true;
    music.volume = 0.24;
    music.play();
  } catch {
    setGameMusic(false);
  }
}
