import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Brand, Shell } from "@/components/alexis";
import { readPendingGame } from "@/lib/pending-game";
import { myGames } from "@/lib/history";
import { findPaidGame, openAfterReturn, openByReturnAddress } from "@/lib/game.functions";

// Grow sends the buyer here after paying. It always looks like the "confirming the payment" screen (never an error),
// then moves to the game that was paid, or to the game the payer checked out from.
export const Route = createFileRoute("/paid")({
  validateSearch: (s: Record<string, unknown>) => s,
  component: Paid,
});

function Paid() {
  const navigate = useNavigate();
  const find = useServerFn(findPaidGame);
  const openNow = useServerFn(openAfterReturn);
  const openByAddress = useServerFn(openByReturnAddress);
  const [otherBrowser, setOtherBrowser] = useState(false);
  const [sec, setSec] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let stop = false;
    const go = (id: string, token: string) => {
      stop = true;
      void navigate({ to: "/play/$gameId", params: { gameId: id }, search: { t: token }, replace: true });
    };
    let pending: { id: string; token: string } | null = null;
    let games: { gameId: string; token: string }[] = [];
    try {
      pending = readPendingGame();
      games = [...(pending ? [{ gameId: pending.id, token: pending.token }] : []), ...myGames().map((g) => ({ gameId: g.id, token: g.token }))].slice(0, 40);
    } catch {}
    if (!games.length) {
      // Grow opened this page in a different browser than the one the game is in: find the game by this phone's
      // network address once Grow confirms the payment, and go straight into it here. Only if that fails, ask to go back.
      (async () => {
        // Grow's confirmation usually lands within seconds; keep asking for up to 90 seconds.
        for (let i = 0; i < 45 && !stop; i++) {
          try {
            const r = await openByAddress();
            if (r.game) return go(r.game.id, r.game.token);
          } catch {}
          await new Promise((res) => setTimeout(res, 2000));
        }
        if (!stop) setOtherBrowser(true);
      })();
      return () => {
        stop = true;
      };
    }
    (async () => {
      // Grow brought the buyer back: open the game they paid from right away (confirmed later by Grow's webhook).
      if (pending) {
        try {
          const r = await openNow({ data: { gameId: pending.id, token: pending.token } });
          if (r.opened) return go(pending.id, pending.token);
        } catch {}
      }
      // A paid game of this phone wins; the pending game's own page also waits for the payment, so go there quickly.
      for (let i = 0; i < 2 && !stop; i++) {
        try {
          const r = await find({ data: { games } });
          if (r.game) return go(r.game.id, r.game.token);
        } catch {}
        await new Promise((res) => setTimeout(res, 1000));
      }
      if (!stop && pending) go(pending.id, pending.token);
      else if (!stop) setOtherBrowser(true);
    })();
    return () => {
      stop = true;
    };
  }, [navigate, find, openNow, openByAddress]);

  const pct = Math.min(95, Math.round(100 * (1 - Math.exp(-sec / 6))));
  return (
    <Shell className="justify-center text-center">
      <Brand />
      <div className="animate-rise space-y-6">
        <div className="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-gold/20 border-t-gold" />
        <h1 className="font-display text-4xl">{otherBrowser ? "התשלום התקבל" : "תודה! פותחים את המשחק המלא…"}</h1>
        {otherBrowser ? (
          <p className="text-xl">התשלום בדרך. חזרו לדפדפן שבו שיחקתם: המשחק המלא ייפתח שם לבד, תוך כמה שניות.</p>
        ) : (
          <p className="text-xl">המשחק המלא נפתח עכשיו.</p>
        )}
        <div className="mx-auto h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
          <div className="h-2 rounded-full bg-gold transition-all duration-1000" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </Shell>
  );
}
