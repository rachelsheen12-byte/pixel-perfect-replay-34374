import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** 38 today; 30 is still accepted from players who started before round 6 was added. */
const LENGTHS = [30, 38];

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
    return {
      role,
      myName: role === "a" ? g.name_a : g.name_b,
      otherName: role === "a" ? g.name_b : g.name_a,
      inviteToken: role === "a" ? g.token_b : null,
      myDone: role === "a" ? !!g.done_a_at : !!g.done_b_at,
      otherDone: role === "a" ? !!g.done_b_at : !!g.done_a_at,
      results: bothDone
        ? { mine: (role === "a" ? g.answers_a : g.answers_b) as number[], theirs: (role === "a" ? g.answers_b : g.answers_a) as number[] }
        : null,
    };
  });

export const submitAnswers = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    access.extend({ answers: z.array(z.number().int().min(0).max(3)).refine((a) => LENGTHS.includes(a.length)) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { g, role, supabaseAdmin } = await load(data.gameId, data.token);
    const doneCol = role === "a" ? "done_a_at" : "done_b_at";
    if (g[doneCol]) throw new Error("התשובות כבר נשלחו");
    const patch =
      role === "a"
        ? { answers_a: data.answers, done_a_at: new Date().toISOString() }
        : { answers_b: data.answers, done_b_at: new Date().toISOString() };
    const { error } = await supabaseAdmin.from("games").update(patch).eq("id", g.id).is(doneCol, null);
    if (error) throw new Error("השליחה נכשלה");
    return { ok: true };
  });
