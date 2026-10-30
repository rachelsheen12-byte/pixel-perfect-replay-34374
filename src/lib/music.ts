import coolVibes from "@/assets/cool-vibes.mp3.asset.json";
import wallpaper from "@/assets/wallpaper.mp3.asset.json";
import carefree from "@/assets/carefree.mp3.asset.json";

/** All tracks are by Kevin MacLeod (incompetech.com), licensed CC BY 4.0 – credit must stay visible. */
export const TRACKS = {
  coolVibes: { title: "Cool Vibes", url: coolVibes.url },
  wallpaper: { title: "Wallpaper", url: wallpaper.url },
  carefree: { title: "Carefree", url: carefree.url },
} as const;

/** The background track chosen for the game. */
export const CHOSEN_TRACK: keyof typeof TRACKS = "coolVibes";

export const MUSIC_VOLUME = 0.12;

/** Music plays once the player has interacted, unless muted or any Alexis video is playing. */
export function musicShouldPlay(s: { started: boolean; muted: boolean; videosPlaying: number }) {
  return s.started && !s.muted && s.videosPlaying === 0;
}
