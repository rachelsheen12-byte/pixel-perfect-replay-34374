import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { NOT_SHARED, getSet, validAnswers, type Answer } from "@/lib/questions";

/** Old games keep a plain answer array (38-question set); new games store { v: 2, answers, shareHealth }. */
type Stored = number[] | { v: 2; answers: Answer[]; shareHealth: boolean } | null;

function versionOf(...stored: unknown[]) {
  return stored.some((x) => Array.isArray(x)) ? ("legacy" as const) : ("v2" as const);
}

function unpack(x: unknown) {
  const s = x as Stored;
  if (Array.isArray(s)) return { answers: s as Answer[], shareHealth: true };
  return { answers: s?.answers ?? [], shareHealth: !!s?.shareHealth };
}

/** The other side's health/emotional answers leave the server only if they agreed to share them. */
function hidePrivate(answers: Answer[], share: boolean, version: "v2" | "legacy") {
  if (share) return answers;
  const qs = getSet(version).questions;
  return answers.map((a, i) => (qs[i]?.private ? NOT_SHARED : a));
}

function rid(len: number) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export const createGame = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ nameA: z.string().trim().min(1).max(40), nameB: z.string().trim().min(1).max(40) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = rid(10);
    const token_a = rid(24);
    const token_b = rid(24);
    const { error } = await supabaseAdmin
      .from("games")
      .insert({ id, name_a: data.nameA, name_b: data.nameB, token_a, token_b });
    if (error) throw new Error("לא הצלחנו ליצור משחק");
    return { id, tokenA: token_a, tokenB: token_b };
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
    const bothDone = !!g.done_a_at && !!g.done_b_at;
    const version = versionOf(g.answers_a, g.answers_b);
    const mine = unpack(role === "a" ? g.answers_a : g.answers_b);
    const theirs = unpack(role === "a" ? g.answers_b : g.answers_a);
    return {
      role,
      version,
      myName: role === "a" ? g.name_a : g.name_b,
      otherName: role === "a" ? g.name_b : g.name_a,
      inviteToken: role === "a" ? g.token_b : null,
      myDone: role === "a" ? !!g.done_a_at : !!g.done_b_at,
      otherDone: role === "a" ? !!g.done_b_at : !!g.done_a_at,
      results: bothDone
        ? {
            mine: mine.answers,
            theirs: hidePrivate(theirs.answers, theirs.shareHealth, version),
            myShare: mine.shareHealth,
            theirShare: theirs.shareHealth,
          }
        : null,
    };
  });

export const submitAnswers = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    access
      .extend({
        answers: z.array(z.union([z.number().int(), z.array(z.number().int()).max(10)])).max(60),
        shareHealth: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    const doneCol = role === "a" ? "done_a_at" : "done_b_at";
    if (g[doneCol]) throw new Error("התשובות כבר נשלחו");
    const version = versionOf(g.answers_a, g.answers_b);
    if (!validAnswers(getSet(version), data.answers)) throw new Error("התשובות אינן תקינות");
    const stored = version === "legacy" ? data.answers : { v: 2, answers: data.answers, shareHealth: !!data.shareHealth };
    const patch =
      role === "a"
        ? { answers_a: stored, done_a_at: new Date().toISOString() }
        : { answers_b: stored, done_b_at: new Date().toISOString() };
    const { error } = await supabaseAdmin.from("games").update(patch).eq("id", g.id).is(doneCol, null);
    if (error) throw new Error("השליחה נכשלה");
    return { ok: true };
  });
