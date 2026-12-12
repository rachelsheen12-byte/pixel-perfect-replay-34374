import { useEffect, useState } from "react";
import { forgetGame, myGames, type MyGame } from "@/lib/history";

/** "המשחקים שלי": games played on this device, with the match percentage once both sides finished. */
export function MyGames({ me }: { me?: string | undefined }) {
  const [all, setAll] = useState<MyGame[]>([]);
  const [who, setWho] = useState<string | undefined>(me);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => setAll(myGames()), []);
  useEffect(() => setWho(me), [me]);
  // A shared phone may hold games of several players: show one player's games, with a chip to switch to another.
  const names = [...new Set(all.map((g) => g.me))];
  const current = who && names.includes(who) ? who : names[0];
  const games = all.filter((g) => g.me === current);
  if (!games.length) return null;
  return (
    <div className="space-y-2 text-right">
      <p className="text-sm font-bold text-gold">המשחקים של {current}</p>
      {names.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {names.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setWho(n)}
              className={
                n === current
                  ? "rounded-full bg-primary px-3 py-1 text-xs text-primary-foreground"
                  : "rounded-full border border-border px-3 py-1 text-xs text-muted-foreground"
              }
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {games.map((g) =>
        asking === g.id ? (
          <div key={g.id} className="glass flex flex-wrap items-center gap-3 rounded-2xl p-3">
            <span className="flex-1 text-sm">
              להסיר את {g.me} ו{g.other} מהרשימה שלך?
            </span>
            <button
              type="button"
              className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground"
              onClick={() => {
                forgetGame(g.id);
                setAll(myGames());
                setAsking(null);
              }}
            >
              להסיר
            </button>
            <button type="button" className="rounded-full border border-border px-4 py-2 text-sm" onClick={() => setAsking(null)}>
              ביטול
            </button>
          </div>
        ) : (
          <div key={g.id} className="flex gap-2">
            <a
              href={`/play/${encodeURIComponent(g.id)}?t=${encodeURIComponent(g.token)}`}
              className="glass flex flex-1 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <span>
                {g.me} ו{g.other}
                {g.trial && <span className="text-xs text-muted-foreground"> · ניסיון</span>}
              </span>
              {g.pct != null ? (
                <span className="font-display text-xl text-gold" dir="ltr">
                  {g.pct}%
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">ממתין לתוצאות</span>
              )}
            </a>
            <button
              type="button"
              aria-label={`להסיר את ${g.me} ו${g.other} מהרשימה`}
              className="glass rounded-2xl px-4 text-muted-foreground"
              onClick={() => setAsking(g.id)}
            >
              ✕
            </button>
          </div>
        ),
      )}
    </div>
  );
}
