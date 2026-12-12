import { useEffect, useState } from "react";
import { forgetGame, myGames, type MyGame } from "@/lib/history";

/** "המשחקים שלי": games played on this device, with the match percentage once both sides finished. */
export function MyGames({ me }: { me?: string | undefined }) {
  const [all, setAll] = useState<MyGame[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => setAll(myGames()), []);
  // Only this player's games; if none are saved under that name, every game on this phone.
  const mine = me ? all.filter((g) => g.me === me) : [];
  const games = mine.length ? mine : all;
  if (!games.length) return null;
  return (
    <div className="space-y-2 text-right">
      <p className="text-sm font-bold text-gold">המשחקים שלי</p>
      {games.map((g) =>
        asking === g.id + g.token ? (
          <div key={g.id + g.token} className="glass flex flex-wrap items-center gap-3 rounded-2xl p-3">
            <span className="flex-1 text-sm">
              להסיר את {g.me} עם {g.other} מהרשימה שלך?
            </span>
            <button
              type="button"
              className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground"
              onClick={() => {
                forgetGame(g.id, g.token);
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
          <div key={g.id + g.token} className="flex gap-2">
            <a
              href={`/play/${encodeURIComponent(g.id)}?t=${encodeURIComponent(g.token)}`}
              className="glass flex flex-1 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <span>
                {g.me} עם {g.other}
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
              onClick={() => setAsking(g.id + g.token)}
            >
              ✕
            </button>
          </div>
        ),
      )}
    </div>
  );
}
