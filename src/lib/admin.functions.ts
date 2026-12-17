import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { PRICE_ILS } from "@/lib/grow";

/**
 * The admin page counts only games from this moment on (the owner asked to start fresh again on 13.12.2026).
 * Older games are not deleted: their links still work, and clearing this brings them back into the numbers.
 */
const STATS_FROM = "2026-12-13T12:50:00Z";

type Fb = { stars?: number; text?: string | null; at?: string } | null;

export function passwordOk(given: string) {
  const want = process.env["ADMIN_PASSWORD"];
  if (!want) return "missing" as const;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? ("ok" as const) : ("wrong" as const);
}

/** Owner-only overview: how many played, payments, ratings and written feedback. */
export const getAdminStats = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ password: z.string().max(200), tests: z.array(z.string().max(40)).max(1000).optional(), untests: z.array(z.string().max(40)).max(1000).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const check = passwordOk(data.password);
    if (check !== "ok") return { error: check };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("games")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) return { error: "db" as const };
    // Test games made from the test buttons are left out of every number.
    const all = (rows ?? []).filter((g) => !(g.name_a === "בדיקה א" && g.name_b === "בדיקה ב"));
    // Ratings and written feedback are kept from every game; everything else counts from STATS_FROM.
    // Games the owner marked as her own tests (kept on her phone) are listed apart and left out of every number.
    // Her tests are the games this device sent, those saved as hers in the database (from any of her devices),
    // and any game paid with an email one of her tests used. This device's list is saved too, so her other devices see it.
    const untests = new Set(data.untests ?? []);
    const testIds = new Set([...(data.tests ?? []), ...all.filter((g) => (g as { owner_test?: boolean }).owner_test).map((g) => g.id)].filter((id) => !untests.has(id)));
    const ownerEmails = new Set(all.filter((g) => testIds.has(g.id) && g.buyer_email).map((g) => String(g.buyer_email).toLowerCase()));
    for (const g of all) if (g.buyer_email && ownerEmails.has(String(g.buyer_email).toLowerCase()) && !untests.has(g.id)) testIds.add(g.id);
    if (all[0] && "owner_test" in all[0]) {
      const add = all.filter((g) => testIds.has(g.id) && !(g as { owner_test?: boolean }).owner_test).map((g) => g.id);
      const del = all.filter((g) => untests.has(g.id) && (g as { owner_test?: boolean }).owner_test).map((g) => g.id);
      if (add.length) await supabaseAdmin.from("games").update({ owner_test: true } as never).in("id", add);
      if (del.length) await supabaseAdmin.from("games").update({ owner_test: false } as never).in("id", del);
    }
    const testGames = all.filter((g) => testIds.has(g.id));
    const games = all.filter((g) => g.created_at >= STATS_FROM && !testIds.has(g.id));

    const feedback: { name: string; other: string; stars: number; text: string | null; at: string }[] = [];
    for (const g of all) {
      if (testIds.has(g.id)) continue;
      for (const [fb, name, other] of [
        [g.feedback_a as Fb, g.name_a, g.name_b],
        [g.feedback_b as Fb, g.name_b, g.name_a],
      ] as const) {
        // Feedback is shown anonymously: no names reach the admin page with it (owner's privacy request).
        if (fb?.stars) feedback.push({ name: "", other: "", stars: fb.stars, text: fb.text || null, at: fb.at || g.created_at });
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
    // How the full game was opened: a Grow payment, the free access code, or not opened (free 5 questions only).
    const entry = (g: (typeof games)[number]) => (g.grow_transaction_id ? "שילמו" : g.paid && g.buyer_name === "unconfirmed" ? "שילמו? מחכה לאישור Grow" : g.paid && g.buyer_name === "pilot" ? "פיילוט (30 שאלות)" : g.paid ? "נכנסו עם קוד" : "חינם (5 שאלות)");
    const now = Date.now();
    const ago = (t: string | null) => (t ? (now - new Date(t).getTime()) / 36e5 : 0);

    // Every payment that came through Grow, newest first.
    const payments = games
      .filter((g) => g.grow_transaction_id)
      .map((g) => ({ id: g.id, at: g.paid_at || g.created_at, a: g.name_a, b: g.name_b, email: g.buyer_email, tx: g.grow_transaction_id as string, amount: PRICE_ILS }))
      .sort((x, y) => y.at.localeCompare(x.at));

    // Things that may need the owner's attention. Each has a stable key so the page alerts only once.
    const problems: { key: string; at: string; title: string; detail: string }[] = [];
    for (const g of games) {
      const who = `${g.name_a} עם ${g.name_b}`;
      if (!g.paid && g.checkout_at && ago(g.checkout_at) > 0.5 && ago(g.checkout_at) < 24 * 14)
        problems.push({
          key: `pay-${g.id}-${g.checkout_at}`, at: g.checkout_at, title: `תשלום לא הושלם: ${who}`,
          detail: `יצאו לדף התשלום${g.buyer_email ? ` (${g.buyer_email})` : ""} והמשחק לא נפתח. אם שילמו בכל זאת, כנראה שילמו במייל אחר. בדקו בגרואו.`,
        });
      if (g.paid && g.buyer_name === "unconfirmed" && !g.grow_transaction_id && ago(g.paid_at) > 0.25)
        problems.push({
          key: `unconfirmed-${g.id}`, at: g.paid_at as string, title: `נפתח בלי אישור תשלום: ${who}`,
          detail: `המשחק נפתח כשחזרו מ־Grow, אבל Grow לא אישר תשלום${g.buyer_email ? ` (${g.buyer_email})` : ""}. בדקו בגרואו אם שילמו.`,
        });
      if (g.paid && g.paid_at && !(g.done_a_at && g.done_b_at) && ago(g.paid_at) > 72 && ago(g.paid_at) < 24 * 30)
        problems.push({
          key: `stuck-${g.id}`, at: g.paid_at, title: `שילמו ולא סיימו: ${who}`,
          detail: "עברו יותר מ־3 ימים מהתשלום ואחד הצדדים עוד לא סיים את המשחק המלא.",
        });
    }
    for (const f of feedback)
      if (f.stars <= 2 && f.at >= STATS_FROM)
        problems.push({ key: `fb-${f.name}-${f.at}`, at: f.at, title: `דירוג נמוך (${f.stars}): ${f.name}`, detail: f.text || "בלי מילים" });
    // Requests from the support bot (the table exists once 0007_support_tickets.sql was run in Supabase).
    const { data: tk, error: tkErr } = await supabaseAdmin
      .from("support_tickets")
      .select("id,created_at,name,contact,game_id,messages,status")
      .order("created_at", { ascending: false })
      .limit(200);
    const tickets = (tk ?? []).map((t) => ({ ...t, messages: (t.messages as { role: string; content: string }[]) ?? [] }));
    for (const t of tickets)
      if (t.status === "open") {
        const first = t.messages.find((m) => m.role === "user")?.content ?? "";
        problems.push({ key: `ticket-${t.id}`, at: t.created_at, title: `פנייה לשירות: ${t.name}`, detail: `${t.contact} · ${first.slice(0, 140)}` });
      }
    problems.sort((x, y) => y.at.localeCompare(x.at));

    // The mailing list: payers who ticked the news box (the table exists once 0009_marketing_consent.sql was run).
    const { data: ml, error: mlErr } = await supabaseAdmin
      .from("marketing_consents" as never)
      .select("email,created_at,unsubscribed_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    const mailing = ((ml ?? []) as { email: string; created_at: string; unsubscribed_at: string | null }[]).filter((m) => !m.unsubscribed_at);

    // Everyone who answered at least the first questions.
    const players: { name: string; other: string; at: string; stage: string; entry: string }[] = [];
    for (const g of games) {
      const stage = (done: string | null, trial: string | null) => (done ? "משחק מלא" : trial ? "5 שאלות" : "");
      const sa = stage(g.done_a_at, g.trial_a_at);
      const sb = stage(g.done_b_at, g.trial_b_at);
      if (sa) players.push({ name: g.name_a, other: g.name_b, at: g.done_a_at || g.trial_a_at || g.created_at, stage: sa, entry: entry(g) });
      if (sb) players.push({ name: g.name_b, other: g.name_a, at: g.done_b_at || g.trial_b_at || g.created_at, stage: sb, entry: entry(g) });
    }
    players.sort((x, y) => y.at.localeCompare(x.at));
    // The one big number on top: everyone who played (answered at least once) since STATS_FROM, the owner's own games
    // included, the fake test-button games left out. A number only, no names (owner's privacy request).
    const since = all.filter((g) => g.created_at >= STATS_FROM);
    const everyone = since.filter((g) => g.trial_a_at || g.done_a_at).length + since.filter((g) => g.trial_b_at || g.done_b_at).length;
    return {
      everyone,
      price: PRICE_ILS,
      from: STATS_FROM,
      totals: {
        games: games.length,
        players: games.filter((g) => g.trial_a_at || g.done_a_at).length + games.filter((g) => g.trial_b_at || g.done_b_at).length,
        trialsDone: games.filter((g) => g.trial_a_at && g.trial_b_at).length,
        paid,
        paidGrow: games.filter((g) => g.grow_transaction_id).length,
        codes: games.filter((g) => g.paid && !g.grow_transaction_id && g.buyer_name !== "unconfirmed").length,
        fullDone: games.filter((g) => g.done_a_at && g.done_b_at).length,
        ratings: feedback.length,
        avgStars: feedback.length ? feedback.reduce((s, f) => s + f.stars, 0) / feedback.length : 0,
        starCounts: [1, 2, 3, 4, 5].map((n) => feedback.filter((f) => f.stars === n).length),
      },
      days,
      payments,
      mailing,
      mailingReady: !mlErr,
      tickets,
      ticketsReady: !tkErr,
      problems: problems.slice(0, 100),
      players: players.slice(0, 500),
      feedback: feedback.slice(0, 200),
      tests: testGames.slice(0, 200).map((g) => ({
        id: g.id,
        a: g.name_a,
        b: g.name_b,
        at: g.created_at,
        entry: entry(g),
        status: g.done_a_at && g.done_b_at ? "סיימו משחק מלא" : g.paid ? "המשחק המלא נפתח" : g.trial_a_at && g.trial_b_at ? "סיימו ניסיון" : "התחילו",
      })),
      recent: games.slice(0, 50).map((g) => ({
        id: g.id,
        a: g.name_a,
        b: g.name_b,
        at: g.created_at,
        entry: entry(g),
        status: g.done_a_at && g.done_b_at ? "סיימו משחק מלא" : g.paid ? "שילמו, באמצע" : g.trial_a_at && g.trial_b_at ? "סיימו ניסיון" : "התחילו",
      })),
    };
  });

/** Marks a support request as handled (or opens it again). */
export const setTicketStatus = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ password: z.string().max(200), id: z.string().uuid(), status: z.enum(["open", "done"]) }).parse(d))
  .handler(async ({ data }) => {
    if (passwordOk(data.password) !== "ok") return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("support_tickets").update({ status: data.status }).eq("id", data.id);
    return { ok: !error };
  });

/** Takes an email off the mailing list (kept as unsubscribed, so it is not added back by mistake). */
export const removeFromMailing = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ password: z.string().max(200), email: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    if (passwordOk(data.password) !== "ok") return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("marketing_consents" as never)
      .update({ unsubscribed_at: new Date().toISOString() } as never)
      .eq("email", data.email.trim().toLowerCase());
    return { ok: !error };
  });
