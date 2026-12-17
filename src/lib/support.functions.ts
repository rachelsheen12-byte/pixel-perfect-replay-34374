import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PRICE_ILS } from "@/lib/grow";
import { PILOT } from "@/lib/pilot";
import { FULL_SET, TOTAL } from "@/lib/questions";

const msg = z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1500) });
const gameRef = z.object({ gameId: z.string().max(40), token: z.string().max(60) }).optional();

const PILOT_NOTE = `חשוב מאוד: כרגע יש פיילוט ואין שום תשלום. אל תזכיר/י מחיר, Grow או תשלום. המשחק הוא ${TOTAL} שאלות בבת אחת, בלי שלב חינמי נפרד ובלי קוד. כל מה שכתוב למטה על תשלום, על שלב חינמי ועל קוד לא בתוקף בזמן הפיילוט.
`;

const SYSTEM = `את/ה בוט שירות הלקוחות של "לפני הדייט" (המשחק של אלקסיס). עונים בעברית פשוטה, קצר וחם: עד 3 משפטים.
${PILOT ? PILOT_NOTE : ""}עובדות על המשחק:
- שני אנשים עונים כל אחד בנפרד. 5 השאלות הראשונות בחינם, ורואים תוצאה ראשונה. המשחק המלא (${FULL_SET.total} שאלות) עולה ${PRICE_ILS} ש"ח.
- תשלום אחד פותח את המשחק המלא לשני השחקנים, באותם לינקים. מספיק שאחד ישלם.
- התשלום דרך Grow. חשוב לכתוב באתר ובדף התשלום אותו מייל. אחרי התשלום חוזרים ללשונית של המשחק והמשחק המלא נפתח לבד תוך כמה שניות.
- לכל שחקן לינק אישי משלו. את הלינק של המשחק אל תעבירו לאחרים.
- התוצאות מופיעות רק כששני השחקנים סיימו. אפשר לאשר התראות כדי לדעת כשהצד השני סיים.
- "המשחקים שלי" נשמרים בטלפון שבו שיחקו.
- מדיניות פרטיות ותנאי שימוש מקושרים בתחתית הדף.
כללים:
- אל תמציא/י עובדות. אל תבטיח/י החזר כספי, ואל תבקש/י פרטי אשראי.
- אם שילמו והמשחק לא נפתח, ביקשו החזר, דיווחו על תקלה שלא נפתרה, ביקשו מחיקת מידע, או שאינך יודע/ת את התשובה: הסבר/י שהפנייה תועבר למנהלת המשחק, וסמן/י handoff=true.
- אם יש מידע על המשחק שלהם (בהודעה למטה), השתמש/י בו.`;

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "handoff"],
  properties: { reply: { type: "string" }, handoff: { type: "boolean" } },
} as const;

/** A plain description of the player's game for the bot: payment and progress only, never answers. */
async function gameContext(ref: z.infer<typeof gameRef>) {
  if (!ref?.gameId || !ref.token) return "";
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: g } = await supabaseAdmin
    .from("games")
    .select("token_a,token_b,name_a,name_b,paid,checkout_at,trial_a_at,trial_b_at,done_a_at,done_b_at")
    .eq("id", ref.gameId)
    .maybeSingle();
  if (!g || (ref.token !== g.token_a && ref.token !== g.token_b)) return "";
  const isA = ref.token === g.token_a;
  const me = isA ? g.name_a : g.name_b;
  const other = isA ? g.name_b : g.name_a;
  return `\nמידע על המשחק של הפונה (${me}, משחק/ת עם ${other}):
- המשחק המלא ${g.paid ? "פתוח (שולם)" : "עוד לא שולם"}${!g.paid && g.checkout_at ? `, מישהו יצא לדף התשלום ב־${new Date(g.checkout_at).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" })}` : ""}.
- 5 השאלות: ${me} ${(isA ? g.trial_a_at : g.trial_b_at) ? "סיים/ה" : "עוד לא סיים/ה"}, ${other} ${(isA ? g.trial_b_at : g.trial_a_at) ? "סיים/ה" : "עוד לא סיים/ה"}.
- המשחק המלא: ${me} ${(isA ? g.done_a_at : g.done_b_at) ? "סיים/ה" : "עוד לא סיים/ה"}, ${other} ${(isA ? g.done_b_at : g.done_a_at) ? "סיים/ה" : "עוד לא סיים/ה"}.`;
}

/** One bot turn. Without a Claude key on the server, the bot asks to leave details for the owner. */
export const supportChat = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ messages: z.array(msg).min(1).max(20), game: gameRef }).parse(d))
  .handler(async ({ data }) => {
    const offline = { reply: "כרגע אני לא זמין/ה לענות. השאירו שם ודרך ליצור קשר, והמנהלת תחזור אליכם.", handoff: true };
    if (!process.env["ANTHROPIC_API_KEY"]) return offline;
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const client = new Anthropic();
    try {
      const res = await client.messages.create({
        model: "claude-haiku-5-5",
        max_tokens: 800,
        system: SYSTEM + (await gameContext(data.game)),
        messages: data.messages,
        output_config: { format: { type: "json_schema", schema } },
      });
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      const j = z.object({ reply: z.string().min(1).max(2000), handoff: z.boolean() }).parse(JSON.parse(text));
      return j;
    } catch (e) {
      console.error("[supportChat]", e instanceof Error ? e.message : e);
      return offline;
    }
  });

/** Saves a request for the owner, with the conversation so far. It shows on the admin page. */
export const sendTicket = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(60),
        contact: z.string().trim().min(3).max(120),
        messages: z.array(msg).max(30),
        game: gameRef,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("support_tickets").insert({
      name: data.name,
      contact: data.contact,
      game_id: data.game?.gameId || null,
      messages: data.messages,
    });
    if (error) {
      console.error("[sendTicket]", error.code, error.message);
      return { ok: false };
    }
    return { ok: true };
  });
