import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Brand, Shell } from "@/components/alexis";
import { readPendingGame } from "@/lib/pending-game";

// Grow sends the buyer here after paying. The game itself stays locked until the webhook marks it paid.
export const Route = createFileRoute("/paid")({
  component: Paid,
});

function Paid() {
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const g = readPendingGame();
    if (g) navigate({ to: "/play/$gameId", params: { gameId: g.id }, search: { t: g.token }, replace: true });
    else setMissing(true);
  }, [navigate]);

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
