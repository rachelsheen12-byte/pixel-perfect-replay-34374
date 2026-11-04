import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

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

export function AlexisSays({ children }: { children: ReactNode }) {
  return (
    <blockquote className="relative border-r-2 border-gold/60 pr-4 font-display text-xl leading-relaxed text-foreground/90">
      {children}
    </blockquote>
  );
}
