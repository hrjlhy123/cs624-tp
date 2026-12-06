import { Asset } from "expo-asset";
import { gameAudioAssets, type GameSound } from "./gameAudioAssets";
import { getGameSettings } from "./gameSettings";

type Track = keyof typeof gameAudioAssets;

let context: AudioContext | undefined;
let musicWanted = false;
let musicPending = false;
let music: AudioBufferSourceNode | undefined;
let effect: AudioBufferSourceNode | undefined;
let effectRequest = 0;
const buffers = new Map<Track, Promise<AudioBuffer>>();

function loadTrack(audio: AudioContext, track: Track) {
  const existing = buffers.get(track);
  if (existing) return existing;

  const uri = Asset.fromModule(gameAudioAssets[track]).uri;
  const loading = fetch(uri).then(async (response) => {
    if (!response.ok) throw new Error("Unable to load game audio");
    return audio.decodeAudioData(await response.arrayBuffer());
  }).catch((error: unknown) => {
    buffers.delete(track);
    throw error;
  });
  buffers.set(track, loading);
  return loading;
}

function startTrack(audio: AudioContext, buffer: AudioBuffer, volume: number, loop = false) {
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  source.loop = loop;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.destination);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
  return source;
}

async function startMusic() {
  const audio = context;
  if (!musicWanted || music || musicPending || audio?.state !== "running") return;

  musicPending = true;
  try {
    const buffer = await loadTrack(audio, "music");
    if (musicWanted && audio.state === "running") {
      music = startTrack(audio, buffer, 0.24, true);
    }
  } catch {
    // Audio failure should not interrupt the game.
  } finally {
    musicPending = false;
  }
}

async function resumeAudio() {
  if (typeof window === "undefined" || !window.AudioContext) return;
  context ??= new window.AudioContext();
  if (context.state !== "running" && context.state !== "closed") {
    await context.resume();
  }
  return context;
}

export function unlockGameAudio() {
  const { backgroundMusic, soundEffects } = getGameSettings();
  if (!backgroundMusic && !soundEffects) return;
  void resumeAudio().then(startMusic).catch(() => {});
}

export function setGameMusic(playing: boolean) {
  if (musicWanted === playing) return;
  musicWanted = playing;
  if (playing) {
    void startMusic();
  } else {
    music?.stop();
    music = undefined;
  }
}

export function stopGameSound() {
  effectRequest += 1;
  effect?.stop();
  effect = undefined;
}

export function playGameSound(sound: GameSound) {
  if (!getGameSettings().soundEffects || typeof document === "undefined" || document.hidden) return;

  stopGameSound();
  const request = effectRequest;
  void resumeAudio().then(async (audio) => {
    if (audio?.state !== "running") return;
    const buffer = await loadTrack(audio, sound);
    if (request !== effectRequest || document.hidden || !getGameSettings().soundEffects) return;
    const source = startTrack(audio, buffer, 0.42);
    effect = source;
    source.addEventListener("ended", () => {
      if (effect === source) effect = undefined;
    }, { once: true });
  }).catch(() => {});
}
