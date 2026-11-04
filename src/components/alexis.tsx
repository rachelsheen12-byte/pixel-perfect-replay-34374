import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMusic } from "@/components/music";
import introVideo from "@/assets/videos/alexis_intro.mp4.asset.json";

/** Set a video URL here once Alexis's clips are ready. */
export const VIDEOS: Record<"intro" | "results" | "ending", string | null> = {
  intro: introVideo.url,
  results: null,
  ending: null,
};

export function Shell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-8", className)}>
      {children}
    </main>
  );
}

export function Brand() {
  return (
    <div className="mb-6 text-center">
      <span className="font-display text-sm tracking-[0.5em] text-gold">ALEXIS</span>
    </div>
  );
}

export function GoldButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn(
        "bg-gold-gradient shadow-glow w-full rounded-full px-6 py-4 text-lg font-medium text-primary-foreground transition active:scale-[0.98] disabled:opacity-40",
        className,
      )}
    />
  );
}

export function GhostButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn(
        "w-full rounded-full border border-gold/40 px-6 py-3.5 text-base text-gold transition hover:bg-gold/10 active:scale-[0.98] disabled:opacity-40",
        className,
      )}
    />
  );
}

export function VideoSlot({ kind }: { kind: keyof typeof VIDEOS }) {
  const src = VIDEOS[kind];
  const { videoStarted, videoStopped } = useMusic();
  const playing = useRef(false);
  const start = () => {
    if (!playing.current) (playing.current = true), videoStarted();
  };
  const stop = () => {
    if (playing.current) (playing.current = false), videoStopped();
  };
  useEffect(() => stop, []);
  return (
    <div className="glass relative aspect-[9/12] w-full overflow-hidden rounded-2xl">
      {src ? (
        <video src={src} controls playsInline onPlay={start} onPause={stop} onEnded={stop} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-gold/50">
            <Play className="h-7 w-7 text-gold" />
          </div>
          <span className="font-display text-lg text-gold">אלקסיס</span>
          <span className="text-xs">כאן יופיע הסרטון</span>
        </div>
      )}
    </div>
  );
}

export function AlexisSays({ children }: { children: ReactNode }) {
  return (
    <blockquote className="relative border-r-2 border-gold/60 pr-4 font-display text-xl leading-relaxed text-foreground/90">
      {children}
    </blockquote>
  );
}
