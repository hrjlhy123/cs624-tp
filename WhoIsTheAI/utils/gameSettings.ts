import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";

export type GameSettings = {
  autoFocusAnswer: boolean;
  showCountdown: boolean;
  compactMode: boolean;
  soundEffects: boolean;
  backgroundMusic: boolean;
};

export const defaultSettings: GameSettings = {
  autoFocusAnswer: true,
  showCountdown: true,
  compactMode: false,
  soundEffects: false,
  backgroundMusic: false,
};

const storageKey = "who-is-the-ai:settings";
const listeners = new Set<() => void>();
let currentSettings = defaultSettings;
let loaded = false;

export function getGameSettings() {
  return currentSettings;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function loadSettings() {
  if (loaded || Platform.OS !== "web" || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}");
    if (!saved || typeof saved !== "object") return;

    const next = { ...currentSettings };
    for (const key of Object.keys(defaultSettings) as (keyof GameSettings)[]) {
      if (typeof saved[key] === "boolean") next[key] = saved[key];
    }
    currentSettings = next;
    listeners.forEach((listener) => listener());
  } catch {
    // The current session still works when browser storage is unavailable.
  }
}

export function useGameSettings() {
  const settings = useSyncExternalStore(subscribe, getGameSettings, () => defaultSettings);
  useEffect(loadSettings, []);
  return settings;
}

export function updateGameSettings(settings: Partial<GameSettings>) {
  loadSettings();
  currentSettings = {
    ...currentSettings,
    ...settings,
  };

  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(currentSettings));
    } catch {
      // Keep the preference in memory for this session.
    }
  }
  listeners.forEach((listener) => listener());
}
