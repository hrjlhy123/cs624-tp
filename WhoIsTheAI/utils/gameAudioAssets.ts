export const gameAudioAssets = {
  confirm: require("../assets/audio/confirm.wav"),
  phase: require("../assets/audio/phase.wav"),
  win: require("../assets/audio/win.wav"),
  lose: require("../assets/audio/lose.wav"),
  music: require("../assets/audio/music.wav"),
} satisfies Record<string, number>;

export type GameSound = Exclude<keyof typeof gameAudioAssets, "music">;
