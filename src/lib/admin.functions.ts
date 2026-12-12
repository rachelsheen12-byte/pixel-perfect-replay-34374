import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { PRICE_ILS } from "@/lib/grow";

type Fb = { stars?: number; text?: string | null; at?: string } | null;

function passwordOk(given: string) {
  const want = process.env["ADMIN_PASSWORD"];
  if (!want) return "missing" as const;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? ("ok" as const) : ("wrong" as const);
}

/** Owner-only overview: how many played, payments, ratings and written feedback. */
export const getAdminStats = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const check = passwordOk(data.password);
    if (check !== "ok") return { error: check };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("games")
      .select("id,name_a,name_b,created_at,paid,paid_at,trial_a_at,trial_b_at,done_a_at,done_b_at,feedback_a,feedback_b,grow_transaction_id")
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) return { error: "db" as const };
    // Test games made from the test buttons are left out of every number.
    const games = (rows ?? []).filter((g) => !(g.name_a === "בדיקה א" && g.name_b === "בדיקה ב"));

    const feedback: { name: string; other: string; stars: number; text: string | null; at: string }[] = [];
    for (const g of games) {
      for (const [fb, name, other] of [
        [g.feedback_a as Fb, g.name_a, g.name_b],
        [g.feedback_b as Fb, g.name_b, g.name_a],
      ] as const) {
        if (fb?.stars) feedback.push({ name, other, stars: fb.stars, text: fb.text || null, at: fb.at || g.created_at });
      }
    }
    feedback.sort((x, y) => y.at.localeCompare(x.at));

    const today = new Date();
    const days: { day: string; games: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 864e5);
      const key = d.toISOString().slice(0, 10);
      days.push({ day: key, games: games.filter((g) => g.created_at.slice(0, 10) === key).length });
    }

    const paid = games.filter((g) => g.paid).length;
    return {
      price: PRICE_ILS,
      totals: {
        games: games.length,
        players: games.filter((g) => g.trial_a_at || g.done_a_at).length + games.filter((g) => g.trial_b_at || g.done_b_at).length,
        trialsDone: games.filter((g) => g.trial_a_at && g.trial_b_at).length,
        paid,
        paidGrow: games.filter((g) => g.grow_transaction_id).length,
        fullDone: games.filter((g) => g.done_a_at && g.done_b_at).length,
        ratings: feedback.length,
        avgStars: feedback.length ? feedback.reduce((s, f) => s + f.stars, 0) / feedback.length : 0,
        starCounts: [1, 2, 3, 4, 5].map((n) => feedback.filter((f) => f.stars === n).length),
      },
      days,
      feedback: feedback.slice(0, 200),
      recent: games.slice(0, 50).map((g) => ({
        a: g.name_a,
        b: g.name_b,
        at: g.created_at,
        status: g.done_a_at && g.done_b_at ? "סיימו משחק מלא" : g.paid ? "שילמו, באמצע" : g.trial_a_at && g.trial_b_at ? "סיימו ניסיון" : "התחילו",
      })),
    };
  });
