import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { CHOSEN_TRACK, MUSIC_VOLUME, TRACKS, musicShouldPlay } from "@/lib/music";

const Ctx = createContext({ videoStarted: () => {}, videoStopped: () => {} });

/** Videos call these so background music pauses while they play and resumes after. */
export const useMusic = () => useContext(Ctx);

export function MusicProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videosPlaying, setVideosPlaying] = useState(0);
  const track = TRACKS[CHOSEN_TRACK];
  const playing = musicShouldPlay({ started, muted, videosPlaying });

  useEffect(() => {
    try {
      setMuted(localStorage.getItem("alexis:music-muted") === "1");
    } catch {}
  }, []);

  // Browsers only allow sound after a tap, so music begins on the first interaction.
  useEffect(() => {
    if (started) return;
    const go = () => setStarted(true);
    document.addEventListener("pointerdown", go, { once: true });
    document.addEventListener("keydown", go, { once: true });
    return () => {
      document.removeEventListener("pointerdown", go);
      document.removeEventListener("keydown", go);
    };
  }, [started]);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.volume = MUSIC_VOLUME;
    if (playing) void a.play().catch(() => {});
    else a.pause();
  }, [playing]);

  const videoStarted = useCallback(() => setVideosPlaying((n) => n + 1), []);
  const videoStopped = useCallback(() => setVideosPlaying((n) => Math.max(0, n - 1)), []);

  const toggle = () => {
    setStarted(true);
    setMuted((m) => {
      try {
        localStorage.setItem("alexis:music-muted", m ? "0" : "1");
      } catch {}
      return !m;
    });
  };

  return (
    <Ctx.Provider value={{ videoStarted, videoStopped }}>
      <audio ref={audio} src={track.url} loop preload="auto" aria-hidden />
      {children}
      <button
        onClick={toggle}
        aria-label={muted ? "הפעלת המוזיקה" : "השתקת המוזיקה"}
        className="glass fixed left-3 top-3 z-50 flex h-9 w-9 items-center justify-center rounded-full text-gold"
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
      <p dir="ltr" className="pb-3 text-center text-[10px] text-muted-foreground/70">
        Music: “{track.title}” – Kevin MacLeod (incompetech.com) ·{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline">
          CC BY 4.0
        </a>
      </p>
    </Ctx.Provider>
  );
}
