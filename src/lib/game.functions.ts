import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CURRENT_SET, NOT_SHARED, TRIAL_SET, getSet, validAnswers, type Answer, type QuestionSet } from "@/lib/questions";
import { sharedItems, type PersonalSummary } from "@/lib/summary";
import { cleanEmail, looksLikeEmail } from "@/lib/email";
import { getRequest } from "@tanstack/react-start/server";
import { createHash } from "node:crypto";

/**
 * A short fingerprint of the caller's network address, kept at checkout in buyer_phone as "ip:<hash>" (never a real
 * phone, so the webhook's phone match is unaffected). It lets /paid open the paid game even when Grow returns the buyer
 * in another browser on the same phone (e.g. after paying in a payment app), where the game's link is not stored.
 */
function ipTag(): string | null {
  try {
    const h = getRequest()?.headers;
    const ip = (h?.get("x-forwarded-for")?.split(",")[0] || h?.get("x-real-ip") || "").trim();
    if (!ip) return null;
    return "ip:" + createHash("sha256").update("alexis:" + ip).digest("hex").slice(0, 24);
  } catch {
    return null;
  }
}

/**
 * Old games keep a plain answer array (38-question set); later games store { v, answers, shareHealth }:
 * v 2 is the 30-question set, v 3 the current 25-question set.
 */
type Stored = number[] | { v: 2 | 3 | 4 | 5 | 6 | 7 | 8; answers: Answer[]; shareHealth: boolean; top?: number[] } | null;

const vOf = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as { v?: number }).v : undefined);

/** The full-game set a game uses: decided by what was already stored, the current set when nothing was. */
function versionOf(...stored: unknown[]) {
  if (stored.some((x) => Array.isArray(x))) return "legacy" as const;
  if (stored.some((x) => vOf(x) === 2)) return "v2" as const;
  if (stored.some((x) => vOf(x) === 3)) return "v3" as const;
  if (stored.some((x) => vOf(x) === 4)) return "v4" as const;
  if (stored.some((x) => vOf(x) === 5)) return "v5" as const;
  if (stored.some((x) => vOf(x) === 6)) return "v6" as const;
  if (stored.some((x) => vOf(x) === 7)) return "v7" as const;
  if (stored.some((x) => vOf(x) === 8)) return "v8" as const;
  return CURRENT_SET.id as "v7" | "v8";
}

/** The free-stage set: answers stored as v 2 were given on the first placeholder questions. */
function trialVersionOf(...stored: unknown[]) {
  if (stored.some((x) => vOf(x) === 2)) return "trial-old" as const;
  if (stored.some((x) => vOf(x) === 3)) return "trial" as const;
  if (stored.some((x) => vOf(x) === 4)) return "trial4" as const;
  return "trial5" as const;
}

const STORE_V = { legacy: 3, v2: 2, v3: 3, v4: 4, v5: 5, v6: 6, v7: 7, v8: 8, trial: 3, "trial-old": 2, trial4: 4, trial5: 5 } as const;

/** The encrypted copy of a player's answers (see src/lib/e2e.ts); the server cannot read it. */
const encOf = (x: unknown) =>
  x && typeof x === "object" && !Array.isArray(x) && typeof (x as { e?: unknown }).e === "string" ? (x as { e: string }).e : null;

/**
 * "Seen" markers: once a player's results are shown, summary_a/summary_b (the old AI-summary cache, no longer shown)
 * hold { seen: time }. When both players have seen the full game's results, the game is wiped (see wipeGame).
 */
const seenOf = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x) && typeof (x as { seen?: unknown }).seen === "string";

/** Wiped: both players saw the full results, so names and answers were deleted. Only the feedback and dates remain. */
const wipedOf = (g: { paid: boolean | null; summary_a: unknown; summary_b: unknown }) => !!g.paid && seenOf(g.summary_a) && seenOf(g.summary_b);

function unpack(x: unknown) {
  const s = x as Stored;
  if (Array.isArray(s)) return { answers: s as Answer[], shareHealth: true, top: [] as number[] };
  return { answers: s?.answers ?? [], shareHealth: !!s?.shareHealth, top: (s?.top ?? []).slice(0, 3) };
}

/** The other side's health/emotional answers leave the server only if they agreed to share them. */
function hidePrivate(answers: Answer[], share: boolean, set: QuestionSet) {
  if (share) return answers;
  const qs = set.questions;
  return answers.map((a, i) => (qs[i]?.private ? NOT_SHARED : a));
}

function rid(len: number) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Every game starts free (the short first stage). Paying, or an access code, opens the full game for both. */
export const createGame = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        nameA: z.string().trim().min(1).max(40),
        nameB: z.string().trim().min(1).max(40),
        /** "שליחה לפרטנר חדש": the game it was pressed in, so that player's answers carry over and they don't answer again. */
        from: z.object({ gameId: z.string().min(1).max(40), token: z.string().min(1).max(60) }).optional(),
        /** The admin password saved on the owner's devices: her games are saved as tests and left out of /admin. */
        owner: z.string().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = rid(10);
    const token_a = rid(24);
    const token_b = rid(24);
    const carried = data.from ? await carriedAnswers(data.from.gameId, data.from.token) : {};
    const { PILOT } = await import("@/lib/pilot");
    // Pilot: no free stage; every game opens straight into the one 30-question game (marked "pilot", never a payment).
    const open = PILOT ? { paid: true, paid_at: new Date().toISOString(), buyer_name: "pilot" } : { paid: false };
    const { error } = await supabaseAdmin.from("games").insert({
      id, name_a: data.nameA, name_b: data.nameB, token_a, token_b, ...open, ...carried,
    });
    if (error) {
      console.error("[createGame] Supabase insert failed:", error);
      throw new Error(`לא הצלחנו ליצור משחק (${error.code || error.message})`);
    }
    if (data.owner) {
      const { passwordOk } = await import("@/lib/admin.functions");
      // Before 0008_owner_tests.sql is run the column is missing and this does nothing; the game is still created.
      if (passwordOk(data.owner) === "ok") await supabaseAdmin.from("games").update({ owner_test: true } as never).eq("id", id);
    }
    if (PILOT) await markCarriedDone(id);
    return { id, tokenA: token_a, tokenB: token_b };
  });

/**
 * The answers a player already gave in another game, ready to be that player's side ("a") of a new game.
 * Only answers on the current question sets (stored as v 3) carry over. Full-game answers count as done
 * once the new game is paid (see markCarriedDone), so the new partner's results appear as soon as they finish.
 */
async function carriedAnswers(gameId: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: g } = await supabaseAdmin
    .from("games")
    .select("token_a,token_b,trial_answers_a,trial_answers_b,trial_a_at,trial_b_at,answers_a,answers_b,done_a_at,done_b_at")
    .eq("id", gameId)
    .maybeSingle();
  if (!g || (token !== g.token_a && token !== g.token_b)) return {};
  const isA = token === g.token_a;
  const trial = isA ? g.trial_answers_a : g.trial_answers_b;
  const full = isA ? g.answers_a : g.answers_b;
  const fullDone = isA ? g.done_a_at : g.done_b_at;
  const now = new Date().toISOString();
  return {
    ...(vOf(trial) === 5 && (isA ? g.trial_a_at : g.trial_b_at) ? { trial_answers_a: trial, trial_a_at: now } : {}),
    ...(vOf(full) === STORE_V[CURRENT_SET.id as "v7" | "v8"] && fullDone ? { answers_a: full } : {}),
  };
}

/** Run right after a game becomes paid: carried-over full answers count as finished. */
export async function markCarriedDone(gameId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const now = new Date().toISOString();
  await supabaseAdmin.from("games").update({ done_a_at: now }).eq("id", gameId).not("answers_a", "is", null).is("done_a_at", null);
  await supabaseAdmin.from("games").update({ done_b_at: now }).eq("id", gameId).not("answers_b", "is", null).is("done_b_at", null);
}

/**
 * Owner's test shortcut: with the access code, makes a game where both players already answered
 * the free questions, so the free results and the payment button open right away.
 */
export const createTestGame = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ code: z.string().max(20), full: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    if (data.code.trim() !== (process.env["FREE_ACCESS_CODE"] || "1234")) return { error: "הקוד שגוי" as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pickFrom = (qs: { options: string[]; multi?: boolean }[]) =>
      qs.map((q) => {
        const n = Math.floor(Math.random() * q.options.length);
        return q.multi ? [n] : n;
      });
    const pick = () => pickFrom(TRIAL_SET.questions);
    const id = rid(10);
    const token_a = rid(24);
    const now = new Date().toISOString();
    // full: a paid game where both already answered the whole game, to check the results and Alexis's summary alone.
    const topIds = () => CURRENT_SET.questions.filter((q) => !q.private).sort(() => Math.random() - 0.5).slice(0, 3).map((q) => q.id);
    const full = data.full
      ? {
          paid: true, paid_at: now,
          answers_a: { v: 5, answers: pickFrom(CURRENT_SET.questions), shareHealth: false, top: topIds() },
          answers_b: { v: 5, answers: pickFrom(CURRENT_SET.questions), shareHealth: false, top: topIds() },
          done_a_at: now, done_b_at: now,
        }
      : {};
    const { error } = await supabaseAdmin.from("games").insert({
      id, name_a: "בדיקה א", name_b: "בדיקה ב", token_a, token_b: rid(24), paid: false,
      trial_answers_a: { v: 5, answers: pick(), shareHealth: false, top: [] },
      trial_answers_b: { v: 5, answers: pick(), shareHealth: false, top: [] },
      trial_a_at: now, trial_b_at: now,
      ...full,
    });
    if (error) throw new Error(`לא הצלחנו ליצור משחק בדיקה (${error.code || error.message})`);
    return { error: null, id, tokenA: token_a };
  });

const access = z.object({ gameId: z.string().min(1).max(40), token: z.string().min(1).max(60) });

async function load(gameId: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: g } = await supabaseAdmin.from("games").select("*").eq("id", gameId).maybeSingle();
  if (!g) throw new Error("המשחק לא נמצא");
  const role = token === g.token_a ? "a" : token === g.token_b ? "b" : null;
  if (!role) throw new Error("הקישור אינו תקין");
  return { g, role: role as "a" | "b", supabaseAdmin };
}

export const getGameState = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.parse(d))
  .handler(async ({ data }) => {
    const { g, role } = await load(data.gameId, data.token);
    const paid = !!g.paid;
    const isA = role === "a";
    // Before payment the players are in the free stage; after it, in the full game.
    const stage = paid ? ("full" as const) : ("trial" as const);
    const version = paid ? versionOf(g.answers_a, g.answers_b) : trialVersionOf(g.trial_answers_a, g.trial_answers_b);
    const myDone = paid ? !!(isA ? g.done_a_at : g.done_b_at) : !!(isA ? g.trial_a_at : g.trial_b_at);
    const otherDone = paid ? !!(isA ? g.done_b_at : g.done_a_at) : !!(isA ? g.trial_b_at : g.trial_a_at);
    const mineRaw = paid ? (isA ? g.answers_a : g.answers_b) : isA ? g.trial_answers_a : g.trial_answers_b;
    const theirsRaw = paid ? (isA ? g.answers_b : g.answers_a) : isA ? g.trial_answers_b : g.trial_answers_a;
    const mine = unpack(mineRaw);
    const theirs = unpack(theirsRaw);
    const bothDone = myDone && otherDone;
    const all = [g.trial_answers_a, g.trial_answers_b, g.answers_a, g.answers_b];
    if (wipedOf(g))
      return {
        role, paid, stage, version, wiped: true as const, checkoutPending: false, paying: false, otherPaying: false,
        myName: "", otherName: "", inviteToken: null, myDone: true, otherDone: true, playedTrial: true,
        feedbackSent: !!(isA ? g.feedback_a : g.feedback_b), encrypted: false, results: null,
      };
    return {
      wiped: false as const,
      role,
      paid,
      stage,
      version,
      /** Someone typed an email and went to Grow; waiting for the payment to be confirmed. */
      checkoutPending: !paid && !!g.checkout_at && (!g.buyer_name || g.buyer_name === role),
      /** This player went to pay in the last 30 minutes: the page shows "confirming the payment" until it is. */
      paying:
        !paid && !!g.checkout_at && (!g.buyer_name || g.buyer_name === role) && Date.now() - new Date(g.checkout_at).getTime() < 30 * 60 * 1000,
      /** The other player started paying in the last 30 minutes (buyer_name holds the payer's side, "a" or "b"), so this one is not asked to pay too. */
      otherPaying:
        !paid && !!g.checkout_at && g.buyer_name === (isA ? "b" : "a") && Date.now() - new Date(g.checkout_at).getTime() < 30 * 60 * 1000,
      myName: isA ? g.name_a : g.name_b,
      otherName: isA ? g.name_b : g.name_a,
      inviteToken: isA ? g.token_b : null,
      myDone,
      otherDone,
      /** True once this player went through the free stage, so the full game skips the welcome screens. */
      playedTrial: !!(isA ? g.trial_a_at : g.trial_b_at),
      feedbackSent: !!(isA ? g.feedback_a : g.feedback_b),
      /** Answers in this game are encrypted in the players' browsers; the results are opened there with the game's key. */
      encrypted: all.some((x) => encOf(x) !== null),
      results: bothDone
        ? {
            mine: mine.answers,
            theirs: hidePrivate(theirs.answers, theirs.shareHealth, getSet(version)),
            myShare: mine.shareHealth,
            theirShare: theirs.shareHealth,
            myTop: mine.top,
            theirTop: theirs.top,
            mineE: encOf(mineRaw),
            theirsE: encOf(theirsRaw),
          }
        : null,
    };
  });

/** Saves the payer's email before sending them to Grow; the Grow webhook finds the game by it. */
export const startCheckout = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.extend({ email: z.string().max(200), marketing: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { PILOT } = await import("@/lib/pilot");
    if (PILOT) return { error: "כרגע זה פיילוט ואין תשלום. הכניסו את קוד הפיילוט כדי להמשיך." };
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    if (g.paid) return { error: null };
    const email = cleanEmail(data.email);
    if (!z.string().email().max(120).safeParse(email).success || !looksLikeEmail(email)) {
      return { error: "כתובת המייל לא נראית תקינה. בדקו שאין בה רווחים או טעות הקלדה." };
    }
    const { error } = await supabaseAdmin.from("games")
      .update({ buyer_email: email, checkout_at: new Date().toISOString(), buyer_name: role, ...(ipTag() ? { buyer_phone: `${ipTag()}:${role}` } : {}) }).eq("id", g.id);
    if (error) throw new Error("לא הצלחנו לשמור את המייל");
    // Only someone who ticked the (unticked) news box joins the mailing list. Before 0009_marketing_consent.sql is run this does nothing.
    if (data.marketing)
      await supabaseAdmin
        .from("marketing_consents" as never)
        .upsert({ email, game_id: g.id, created_at: new Date().toISOString(), unsubscribed_at: null } as never, { onConflict: "email" });
    return { error: null };
  });

/** An access code (FREE_ACCESS_CODE on the server, 1234 if unset) opens the full game without paying. */
export const redeemCode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.extend({ code: z.string().max(20) }).parse(d))
  .handler(async ({ data }) => {
    const { g, supabaseAdmin } = await load(data.gameId, data.token);
    if (g.paid) return { error: null };
    if (data.code.trim() !== (process.env["FREE_ACCESS_CODE"] || "1234")) return { error: "הקוד שגוי" };
    await supabaseAdmin.from("games")
      .update({ paid: true, paid_at: new Date().toISOString(), summary_a: null, summary_b: null }).eq("id", g.id);
    await markCarriedDone(g.id);
    return { error: null };
  });

const summaryShape = z.object({
  matches: z.array(z.string()).max(8),
  questions: z.array(z.string()).max(8),
});

/** Personal summary for the caller, built by AI only from answers both sides agreed to share. Saved per player. */
export const getPersonalSummary = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.extend({ refresh: z.boolean().optional() }).parse(d))
  .handler(async ({ data }): Promise<{ summary: PersonalSummary | null; error: string | null }> => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    // A seen marker lives in summary_a/b; never overwrite it, and a wiped game has no answers left.
    if (seenOf(g.summary_a) || seenOf(g.summary_b)) return { summary: null, error: "התוצאות כבר נמחקו." };
    // Free stage: summary of the short first stage. After payment: of the full game (the free one is cleared then).
    const trial = !g.paid;
    const ready = trial ? !!g.trial_a_at && !!g.trial_b_at : !!g.done_a_at && !!g.done_b_at;
    if (!ready) return { summary: null, error: "הסיכום יהיה מוכן כששניכם תסיימו." };
    const col = role === "a" ? "summary_a" : "summary_b";
    const saved = summaryShape.safeParse(g[col]);
    if (saved.success && !data.refresh) return { summary: saved.data, error: null };

    const set = getSet(trial ? trialVersionOf(g.trial_answers_a, g.trial_answers_b) : versionOf(g.answers_a, g.answers_b));
    const a = trial ? g.trial_answers_a : g.answers_a;
    const b = trial ? g.trial_answers_b : g.answers_b;
    const mine = unpack(role === "a" ? a : b);
    const theirs = unpack(role === "a" ? b : a);
    const items = sharedItems(set, mine.answers, mine.shareHealth, theirs.answers, theirs.shareHealth);
    if (items.length === 0) return { summary: null, error: "אין מספיק תשובות משותפות כדי לכתוב סיכום." };

    const me = role === "a" ? g.name_a : g.name_b;
    const other = role === "a" ? g.name_b : g.name_a;
    const lines = items
      .map((x) => `- ${x.topic} (${x.question}): ${me}: ${x.mine} | ${other}: ${x.theirs} [${x.bucket}]`)
      .join("\n");
    const qs = set.questions;
    const topOf = (ids: number[]) => ids.map((id) => qs.find((q) => q.id === id)?.topic).filter(Boolean).join(", ") || "לא נבחר";
    const priorities = `3 הדברים הכי חשובים ל${me}: ${topOf(mine.top)}\n3 הדברים הכי חשובים ל${other}: ${topOf(theirs.top)}`;

    const { generateSummary, AiError } = await import("@/lib/ai");
    try {
      const summary = await generateSummary(
          "את אלקסיס, מנחה חמה ושנונה במשחק היכרות לפני דייט ראשון. כתבי בעברית פשוטה, בגוף שני, אל השחקן/ית. " +
          "השתמשי רק בתשובות שקיבלת. אל תמציאי עובדות ואל תחליטי בשבילם אם להיפגש. " +
          "התגים: common = חושבים דומה, talk = שווה לדבר, skip = פער חשוב, private = נושא אישי ששניהם בחרו לשתף (התייחסי בעדינות).",
              `כתבי סיכום אישי ל${me} על ההתאמה עם ${other}.\n` +
              `matches: 3 עד 5 נקודות התאמה קצרות (משפט אחד כל אחת).\n` +
              `questions: 3 עד 5 שאלות המשך פתוחות ש${me} יכול/ה לשאול את ${other} בשיחה או בדייט, בעיקר על פערים ונושאים לשיחה.\n` +
              `שימי דגש מיוחד על הנושאים ששניהם סימנו כהכי חשובים: פתחי בהם, ציייני אם יש התאמה או פער בהם, והקדישי להם שאלות המשך.\n${priorities}\n\n` +
              `התשובות:\n${lines}`,
      );
      await supabaseAdmin.from("games").update(role === "a" ? { summary_a: summary } : { summary_b: summary }).eq("id", g.id);
      return { summary, error: null };
    } catch (e) {
      console.error("summary failed", e);
      if (e instanceof AiError && e.status === 429) return { summary: null, error: "יש עומס כרגע. נסו שוב בעוד דקה." };
      // Each reason gets its own wording so the owner can tell what to fix from the screen alone.
      if (e instanceof AiError && e.message === "Missing ANTHROPIC_API_KEY") return { summary: null, error: "הסיכום לא זמין כרגע (חסר מפתח Claude בשרת)." };
      if (e instanceof AiError && e.status === 401) return { summary: null, error: "הסיכום לא זמין כרגע (מפתח Claude לא תקין)." };
      if (e instanceof AiError && (e.status === 402 || (e.status === 400 && /credit|billing/i.test(e.message)))) return { summary: null, error: "הסיכום לא זמין כרגע (אין קרדיט בחשבון Claude)." };
      if (e instanceof AiError && (e.status ?? 0) >= 500) return { summary: null, error: "הסיכום לא זמין כרגע. נסו שוב בעוד כמה דקות." };
      return { summary: null, error: "לא הצלחנו לכתוב את הסיכום. נסו שוב." };
    }
  });

export const submitAnswers = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    access
      .extend({
        answers: z.array(z.union([z.number().int(), z.array(z.number().int()).max(10)])).max(60),
        /** The answers encrypted in the browser; when sent, `answers` is empty and the server stores only this. */
        enc: z.string().min(20).max(20000).regex(/^[A-Za-z0-9_-]+$/).optional(),
        shareHealth: z.boolean().optional(),
        top: z.array(z.number().int().min(1).max(120)).max(3).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    if (!g.paid) {
      // Free stage: the short first set of questions.
      const col = role === "a" ? "trial_a_at" : "trial_b_at";
      if (g[col]) throw new Error("התשובות כבר נשלחו");
      const tv = trialVersionOf(g.trial_answers_a, g.trial_answers_b);
      if (!data.enc && !validAnswers(getSet(tv), data.answers)) throw new Error("התשובות אינן תקינות");
      const stored = data.enc ? { v: STORE_V[tv], e: data.enc } : { v: STORE_V[tv], answers: data.answers, shareHealth: !!data.shareHealth, top: [] };
      const now = new Date().toISOString();
      const patch = role === "a" ? { trial_answers_a: stored, trial_a_at: now } : { trial_answers_b: stored, trial_b_at: now };
      const { error } = await supabaseAdmin.from("games").update(patch).eq("id", g.id).is(col, null);
      if (error) throw new Error("השליחה נכשלה");
      return { ok: true };
    }
    const doneCol = role === "a" ? "done_a_at" : "done_b_at";
    if (g[doneCol]) throw new Error("התשובות כבר נשלחו");
    const version = versionOf(g.answers_a, g.answers_b);
    if (data.enc && version === "legacy") throw new Error("התשובות אינן תקינות");
    if (!data.enc && !validAnswers(getSet(version), data.answers)) throw new Error("התשובות אינן תקינות");
    const stored = data.enc
      ? { v: STORE_V[version], e: data.enc }
      : version === "legacy"
        ? data.answers
        : { v: STORE_V[version], answers: data.answers, shareHealth: !!data.shareHealth, top: [...new Set(data.top ?? [])] };
    const patch =
      role === "a"
        ? { answers_a: stored, done_a_at: new Date().toISOString() }
        : { answers_b: stored, done_b_at: new Date().toISOString() };
    const { error } = await supabaseAdmin.from("games").update(patch).eq("id", g.id).is(doneCol, null);
    if (error) throw new Error("השליחה נכשלה");
    return { ok: true };
  });

/**
 * Called when a player's full-game results are on screen. When both players have seen them, everything personal in the
 * game is deleted at once: names, answers, payment email and network tag. The feedback, dates and links stay, so a
 * player can still rate the game. Why: the owner wanted nothing kept once the results were seen (privacy, pilot).
 */
export const markSeen = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.parse(d))
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    if (!g.paid || !g.done_a_at || !g.done_b_at || wipedOf(g)) return { wiped: wipedOf(g) };
    const col = role === "a" ? "summary_a" : "summary_b";
    if (!seenOf(g[col])) await supabaseAdmin.from("games").update({ [col]: { seen: new Date().toISOString() } } as never).eq("id", g.id);
    const { data: now } = await supabaseAdmin.from("games").select("paid,summary_a,summary_b").eq("id", g.id).maybeSingle();
    if (!now || !wipedOf(now)) return { wiped: false };
    await wipeGame(g.id);
    return { wiped: true };
  });

async function wipeGame(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("games")
    .update({
      name_a: "נמחק", name_b: "נמחק",
      trial_answers_a: null, trial_answers_b: null, answers_a: null, answers_b: null,
      buyer_email: null, buyer_phone: null,
    })
    .eq("id", id);
  if (error) console.error("[wipeGame] failed", id, error);
}

/** How many games have been played (both sides finished). */
export const getUsageCount = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin
    .from("games")
    .select("id", { count: "exact", head: true })
    .not("done_a_at", "is", null)
    .not("done_b_at", "is", null);
  return { count: count ?? 0 };
});

export const sendFeedback = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    access.extend({ stars: z.number().int().min(1).max(5), text: z.string().trim().max(1000).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    const fb = { stars: data.stars, text: data.text || null, at: new Date().toISOString() };
    const { error } = await supabaseAdmin.from("games").update(role === "a" ? { feedback_a: fb } : { feedback_b: fb }).eq("id", g.id);
    if (error) throw new Error("השליחה נכשלה");
    return { ok: true };
  });

/**
 * After Grow: of the games this device knows, the one paid in the last 20 minutes.
 * Why: the payment opens the game the payer checked out from; this sends the device there even if it returned to another game.
 */
export const findPaidGame = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ games: z.array(access).max(40) }).parse(d))
  .handler(async ({ data }) => {
    if (!data.games.length) return { game: null };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const { data: rows } = await supabaseAdmin
      .from("games")
      .select("id,token_a,token_b,paid_at")
      .in("id", [...new Set(data.games.map((g) => g.gameId))])
      .eq("paid", true)
      .gte("paid_at", since);
    const hit = (rows ?? [])
      .filter((r) => data.games.some((g) => g.gameId === r.id && (g.token === r.token_a || g.token === r.token_b)))
      .sort((x, y) => (y.paid_at ?? "").localeCompare(x.paid_at ?? ""))[0];
    if (!hit) return { game: null };
    const mine = data.games.find((g) => g.gameId === hit.id && (g.token === hit.token_a || g.token === hit.token_b))!;
    return { game: { id: mine.gameId, token: mine.token } };
  });

/**
 * Grow returned the buyer to /paid in a browser that does not hold the game (paid in another app or browser).
 * Opens a game here only once Grow itself confirmed its payment (the webhook matched the payer's email to the email
 * typed in the game), and only if it is the one confirmed game that pressed pay from this phone's network address in
 * the last 15 minutes. Never guesses and never opens an unpaid game: /paid keeps asking while Grow confirms.
 */
export const openByReturnAddress = createServerFn({ method: "POST" }).handler(async () => {
  const tag = ipTag();
  if (!tag) return { game: null };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { data: rows } = await supabaseAdmin
    .from("games")
    .select("id,token_a,token_b,buyer_phone")
    .like("buyer_phone", `${tag}:%`)
    .gte("checkout_at", since)
    .eq("paid", true)
    .not("grow_transaction_id", "is", null)
    .limit(2);
  if (!rows || rows.length !== 1) return { game: null };
  const g = rows[0]!;
  const role = g.buyer_phone?.endsWith(":b") ? "b" : "a";
  return { game: { id: g.id, token: role === "a" ? g.token_a : g.token_b } };
});

/**
 * Grow sent the buyer back to /paid: open the full game at once, without waiting for Grow's confirmation
 * (the owner chose speed over the small risk of someone reaching /paid without paying).
 * Only for the player who pressed pay on this game in the last 30 minutes. The game is marked "unconfirmed"
 * until the webhook confirms it; the admin page flags games that stay unconfirmed.
 */
export const openAfterReturn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => access.parse(d))
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    if (g.paid) return { opened: true };
    const recent = !!g.checkout_at && Date.now() - new Date(g.checkout_at).getTime() < 30 * 60 * 1000;
    if (!recent || (g.buyer_name && g.buyer_name !== role)) return { opened: false };
    const { error } = await supabaseAdmin
      .from("games")
      .update({ paid: true, paid_at: new Date().toISOString(), buyer_name: "unconfirmed", summary_a: null, summary_b: null })
      .eq("id", g.id)
      .eq("paid", false);
    if (error) return { opened: false };
    await markCarriedDone(g.id);
    return { opened: true };
  });
