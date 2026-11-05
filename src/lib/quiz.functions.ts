import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CURRENT_SET, NOT_SHARED, validAnswers, type Answer } from "@/lib/questions";
import { sharedItems } from "@/lib/summary";
import { matchScore } from "@/lib/score";

type Stored = { v: 2; answers: Answer[]; shareHealth: boolean; top: number[] };

const answersInput = {
  answers: z.array(z.union([z.number().int(), z.array(z.number().int()).max(10)])).max(60),
  shareHealth: z.boolean().optional(),
  top: z.array(z.number().int().min(1).max(60)).max(3).optional(),
};

function rid(len: number) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => chars[b % chars.length]).join("");
}

function pack(d: { answers: Answer[]; shareHealth?: boolean | undefined; top?: number[] | undefined }): Stored {
  return { v: 2, answers: d.answers, shareHealth: !!d.shareHealth, top: [...new Set(d.top ?? [])].slice(0, 3) };
}
const unpack = (x: unknown) => x as Stored;

/** The signed-in person's own quiz (RLS: only the owner can read it). */
export const getMyQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("quizzes").select("id, slug, name").eq("owner_id", context.userId).maybeSingle();
    return { quiz: data };
  });

/** Filled once per account. Entry rule is the same as the game: code 1234. */
export const createMyQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ name: z.string().trim().min(1).max(40), code: z.string().max(20), ...answersInput }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.code.trim() !== "1234") throw new Error("הקוד אינו נכון");
    if (!validAnswers(CURRENT_SET, data.answers)) throw new Error("התשובות אינן תקינות");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const slug = rid(8);
    const { error } = await supabaseAdmin
      .from("quizzes")
      .insert({ owner_id: context.userId, slug, name: data.name, answers: pack(data) });
    if (error) throw new Error(error.code === "23505" ? "כבר יש לך שאלון" : "השמירה נכשלה");
    return { slug };
  });

/** Public: only the owner's first name, never their answers. */
export const getQuizPublic = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: q } = await supabaseAdmin.from("quizzes").select("name").eq("slug", data.slug).maybeSingle();
    return { name: q?.name ?? null };
  });

export const submitResponse = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ slug: z.string().min(1).max(20), name: z.string().trim().min(1).max(40), ...answersInput }).parse(d),
  )
  .handler(async ({ data }) => {
    if (!validAnswers(CURRENT_SET, data.answers)) throw new Error("התשובות אינן תקינות");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: q } = await supabaseAdmin.from("quizzes").select("id, owner_id, answers").eq("slug", data.slug).maybeSingle();
    if (!q) throw new Error("השאלון לא נמצא");
    const { score } = matchScore(unpack(q.answers).answers, data.answers);
    const { error } = await supabaseAdmin.from("quiz_responses").insert({
      quiz_id: q.id, owner_id: q.owner_id, responder_name: data.name, answers: pack(data), score,
    });
    if (error) throw new Error("השליחה נכשלה");
    return { ok: true };
  });

/** Everyone who answered the caller's quiz (RLS: owner only). */
export const getMyResponses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("quiz_responses")
      .select("id, responder_name, score, seen, created_at")
      .order("created_at", { ascending: false });
    return { list: data ?? [] };
  });

export const markAllSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase.from("quiz_responses").update({ seen: true }).eq("seen", false);
    return { ok: true };
  });

async function loadPair(supabase: typeof import("@/integrations/supabase/client").supabase, id: string) {
  const { data: r } = await supabase.from("quiz_responses").select("*").eq("id", id).maybeSingle();
  if (!r) throw new Error("התשובה לא נמצאה");
  const { data: q } = await supabase.from("quizzes").select("name, answers").eq("id", r.quiz_id).maybeSingle();
  if (!q) throw new Error("השאלון לא נמצא");
  return { r, q, mine: unpack(q.answers), theirs: unpack(r.answers) };
}

/** Full answers of one responder. Health answers only if the responder agreed. */
export const getResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { r, q, mine, theirs } = await loadPair(context.supabase as never, data.id);
    if (!r.seen) await context.supabase.from("quiz_responses").update({ seen: true }).eq("id", r.id);
    const qs = CURRENT_SET.questions;
    return {
      myName: q.name,
      name: r.responder_name,
      score: r.score,
      mine: mine.answers,
      theirs: theirs.shareHealth ? theirs.answers : theirs.answers.map((a, i) => (qs[i]?.private ? NOT_SHARED : a)),
      myTop: mine.top,
      theirTop: theirs.top,
    };
  });

const summaryShape = z.object({ matches: z.array(z.string()).max(8), questions: z.array(z.string()).max(8) });

/** Alexis' witty summary, built from the real comparison and the fixed score. Cached per response. */
export const getResponseSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), refresh: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { r, q, mine, theirs } = await loadPair(context.supabase as never, data.id);
    const saved = summaryShape.safeParse(r.summary);
    if (saved.success && !data.refresh) return { summary: saved.data, error: null };
    const items = sharedItems(CURRENT_SET, mine.answers, mine.shareHealth, theirs.answers, theirs.shareHealth);
    if (!items.length) return { summary: null, error: "אין מספיק תשובות משותפות כדי לכתוב סיכום." };
    const me = q.name, other = r.responder_name;
    const s = matchScore(mine.answers, theirs.answers);
    const lines = items.map((x) => `- ${x.topic}: ${me}: ${x.mine} | ${other}: ${x.theirs} [${x.bucket}]`).join("\n");
    const topOf = (ids: number[]) => ids.map((id) => CURRENT_SET.questions.find((x) => x.id === id)?.topic).filter(Boolean).join(", ") || "לא נבחר";
    const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "את אלקסיס: שנונה, חדה ומצחיקה, אבל לא מעליבה. כתבי בעברית פשוטה, בגוף שני, אל " + me + ". " +
          "השתמשי רק בתשובות ובציון שקיבלת. אל תמציאי עובדות, אל תשני את הציון ואל תחליטי בשבילם אם להיפגש. " +
          "תגים: common = חושבים דומה, talk = שווה לדבר, skip = פער חשוב, private = נושא אישי ששניהם שיתפו (בעדינות).",
        input: [{
          role: "user",
          content:
            `ציון ההתאמה (מחושב, לא לשנות): ${s.score}/10. הסכמות: ${s.common}, שווה לדבר: ${s.talk}, פערים: ${s.skip}.\n` +
            `matches: 3 עד 5 משפטים קצרים ושנונים על ההתאמה והפערים בין ${me} ל${other}.\n` +
            `questions: 3 עד 5 שאלות המשך ש${me} יכול/ה לשאול את ${other}.\n` +
            `הכי חשוב ל${me}: ${topOf(mine.top)}. הכי חשוב ל${other}: ${topOf(theirs.top)}. שימי עליהם דגש.\n\nהתשובות:\n${lines}`,
        }],
        text: { format: { type: "json_schema", name: "summary", strict: true, schema: {
          type: "object", additionalProperties: false, required: ["matches", "questions"],
          properties: { matches: { type: "array", items: { type: "string" } }, questions: { type: "array", items: { type: "string" } } },
        } } },
      });
      const text = res.output.flatMap((o) => (o.type === "message" ? o.content : [])).map((c) => (c.type === "output_text" ? c.text : "")).join("");
      let j: { matches?: string[]; questions?: string[] } = {};
      try { j = JSON.parse(text); } catch {}
      const parsed = summaryShape.safeParse({ matches: j.matches?.slice(0, 8), questions: j.questions?.slice(0, 8) });
      if (!parsed.success) return { summary: null, error: "לא הצלחנו לכתוב את הסיכום. נסו שוב." };
      await context.supabase.from("quiz_responses").update({ summary: parsed.data }).eq("id", r.id);
      return { summary: parsed.data, error: null };
    } catch (e) {
      console.error("summary failed", e instanceof GatewayError ? { code: e.code } : e);
      if (e instanceof GatewayError && e.httpStatus === 429) return { summary: null, error: "יש עומס כרגע. נסו שוב בעוד דקה." };
      return { summary: null, error: "לא הצלחנו לכתוב את הסיכום. נסו שוב." };
    }
  });
