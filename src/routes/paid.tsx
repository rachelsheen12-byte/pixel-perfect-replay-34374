import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Brand, Shell } from "@/components/alexis";
import { useServerFn } from "@tanstack/react-start";
import { readPendingGame } from "@/lib/pending-game";
import { myGames } from "@/lib/history";
import { findPaidGame } from "@/lib/game.functions";

// Grow sends the buyer here after paying. The game itself stays locked until the webhook marks it paid.
export const Route = createFileRoute("/paid")({
  component: Paid,
});

function Paid() {
  const navigate = useNavigate();
  const find = useServerFn(findPaidGame);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    // Prefer a game of this phone that was just paid; otherwise the game the payer checked out from.
    const go = (id: string, token: string) => navigate({ to: "/play/$gameId", params: { gameId: id }, search: { t: token }, replace: true });
    const pending = readPendingGame();
    const games = [...(pending ? [{ gameId: pending.id, token: pending.token }] : []), ...myGames().map((g) => ({ gameId: g.id, token: g.token }))].slice(0, 40);
    find({ data: { games } })
      .then((r) => {
        if (r.game) go(r.game.id, r.game.token);
        else if (pending) go(pending.id, pending.token);
        else setMissing(true);
      })
      .catch(() => (pending ? go(pending.id, pending.token) : setMissing(true)));
  }, [navigate, find]);

  return (
    <Shell className="justify-center text-center">
      <Brand />
      {missing ? (
        <p className="font-display text-2xl">לא מצאנו את המשחק שלך בדפדפן הזה. פתחו את הקישור למשחק מאותו מכשיר שבו שילמתם.</p>
      ) : (
        <span className="font-display text-gold animate-breathe text-2xl">חוזרים למשחק…</span>
      )}
    </Shell>
  );
}
