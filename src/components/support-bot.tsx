import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useLocation } from "@tanstack/react-router";
import { sendTicket, supportChat } from "@/lib/support.functions";

type Msg = { role: "user" | "assistant"; content: string };
const HELLO: Msg = { role: "assistant", content: "היי, אני הבוט של אלקסיס. נתקלתם בבעיה? ספרו לי מה קרה ואנסה לעזור." };
const QUICK = ["שילמתי והמשחק המלא לא נפתח", "הצד השני לא מקבל את הלינק", "איך משלמים?", "יש לי תקלה אחרת"];

/** The "צריכים עזרה?" button and chat on every page except the admin page. */
export function SupportBot() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([HELLO]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [sent, setSent] = useState<"" | "ok" | "fail">("");
  const chat = useServerFn(supportChat);
  const ticket = useServerFn(sendTicket);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, form, open]);
  if (loc.pathname.startsWith("/admin")) return null;

  // On a game page the bot can see whether that game was paid, so it can answer "I paid and nothing opened".
  const m = /^\/play\/([^/]+)/.exec(loc.pathname);
  const t = (loc.search as { t?: unknown }).t;
  const game = m && typeof t === "string" ? { gameId: m[1]!, token: t } : undefined;
  const talk = msgs.slice(1);

  async function ask(q: string) {
    const content = q.trim();
    if (!content || busy) return;
    const next = [...msgs, { role: "user" as const, content }];
    setMsgs(next);
    setText("");
    setBusy(true);
    try {
      const r = await chat({ data: { messages: next.slice(1).slice(-20), game } });
      setMsgs([...next, { role: "assistant", content: r.reply }]);
      if (r.handoff) setForm(true);
    } catch {
      setMsgs([...next, { role: "assistant", content: "משהו השתבש. השאירו פרטים והמנהלת תחזור אליכם." }]);
      setForm(true);
    }
    setBusy(false);
  }

  async function submit() {
    if (!name.trim() || contact.trim().length < 3) return;
    setBusy(true);
    try {
      const r = await ticket({ data: { name, contact, messages: talk.length ? talk : [{ role: "user", content: "פנייה בלי פירוט" }], game } });
      setSent(r.ok ? "ok" : "fail");
    } catch {
      setSent("fail");
    }
    setBusy(false);
  }

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-4 top-[max(14px,env(safe-area-inset-top))] z-50 rounded-full border-2 border-foreground bg-white px-3 py-1.5 text-xs font-bold shadow-[0_3px_0_var(--foreground)]"
      >
        צריכים עזרה?
      </button>
    );

  return (
    <div dir="rtl" className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 mx-auto flex max-h-[80dvh] max-w-md flex-col rounded-2xl border-2 border-foreground bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <span className="font-display text-lg">שירות לקוחות</span>
        <button onClick={() => setOpen(false)} aria-label="סגירה" className="text-xl leading-none">✕</button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {msgs.map((x, i) => (
          <p key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[15px] ${x.role === "user" ? "mr-auto bg-wine text-white" : "bg-muted"}`}>
            {x.content}
          </p>
        ))}
        {busy && !form && <p className="w-16 rounded-2xl bg-muted px-3 py-2 text-center animate-pulse">…</p>}
        {msgs.length === 1 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK.map((q) => (
              <button key={q} onClick={() => void ask(q)} className="rounded-full border border-wine px-3 py-1 text-sm text-wine">{q}</button>
            ))}
          </div>
        )}
        {form && sent !== "ok" && (
          <div className="space-y-2 rounded-2xl border border-border p-3">
            <p className="text-sm font-bold">השאירו פרטים ונחזור אליכם</p>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="שם"
              className="w-full rounded-xl border border-border px-3 py-2 text-base" />
            <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder="מייל או טלפון" dir="ltr"
              className="w-full rounded-xl border border-border px-3 py-2 text-right text-base" />
            <button onClick={() => void submit()} disabled={busy || !name.trim() || contact.trim().length < 3}
              className="w-full rounded-xl bg-gold py-2 font-bold text-white disabled:opacity-50">
              {busy ? "שולחים…" : "שליחת הפנייה"}
            </button>
            {sent === "fail" && <p className="text-sm text-destructive">השליחה לא הצליחה. נסו שוב בעוד רגע.</p>}
          </div>
        )}
        {sent === "ok" && <p className="rounded-2xl bg-sage/15 px-3 py-2 text-[15px]">הפנייה נשלחה. המנהלת תחזור אליכם בהקדם.</p>}
        <div ref={end} />
      </div>
      {sent !== "ok" && (
        <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder="כתבו כאן…"
            className="min-w-0 flex-1 rounded-xl border border-border px-3 py-2 text-base" />
          <button disabled={busy || !text.trim()} className="rounded-xl bg-foreground px-4 font-bold text-white disabled:opacity-50">שליחה</button>
        </form>
      )}
      {!form && talk.length > 0 && sent !== "ok" && (
        <button onClick={() => setForm(true)} className="pb-3 text-xs text-muted-foreground underline">לדבר עם המנהלת</button>
      )}
    </div>
  );
}
