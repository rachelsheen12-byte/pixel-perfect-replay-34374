import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { GhostButton, GoldButton, Shell } from "@/components/alexis";
import { CURRENT_SET, SKIPPED, isUsable, type Answer } from "@/lib/questions";
import { cn } from "@/lib/utils";

type Step = { type: "intro"; r: number } | { type: "q"; i: number } | { type: "review" };
export type QuizResult = { answers: Answer[]; shareHealth: boolean; top: number[] };

/** The 30-question flow, reused by the personal quiz and by people answering it. */
export function QuizForm({
  storageKey,
  consentText,
  onSubmit,
}: {
  storageKey: string;
  consentText: string;
  onSubmit: (r: QuizResult) => Promise<void>;
}) {
  const set = CURRENT_SET;
  const { rounds, questions, total } = set;
  const steps = useMemo(() => {
    const s: Step[] = [];
    let i = 0;
    rounds.forEach((round, r) => {
      s.push({ type: "intro", r });
      round.questions.forEach(() => s.push({ type: "q", i: i++ }));
    });
    s.push({ type: "review" });
    return s;
  }, [rounds]);
  const [answers, setAnswers] = useState<(Answer | null)[]>(() => Array(total).fill(null));
  const [shareHealth, setShareHealth] = useState(false);
  const [top, setTop] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (saved?.answers?.length === total) {
        setAnswers(saved.answers);
        setStep(saved.step ?? 0);
      }
    } catch {}
    setHydrated(true);
  }, [storageKey, total]);
  useEffect(() => {
    if (hydrated) localStorage.setItem(storageKey, JSON.stringify({ answers, step }));
  }, [answers, step, hydrated, storageKey]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  if (!hydrated) return null;
  const cur = steps[step]!;
  const next = () => setStep((s) => Math.min(s + 1, steps.length - 1));
  const answeredCount = answers.filter((a) => a !== null).length;
  const header = (
    <div className="mb-8 space-y-3">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        {step > 0 ? (
          <button onClick={() => setStep((s) => Math.max(s - 1, 0))} className="flex items-center gap-1 text-gold">
            <ChevronRight className="h-4 w-4" /> הקודם
          </button>
        ) : (
          <span />
        )}
        <span>{answeredCount} / {total}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="bg-gold-gradient h-full transition-all duration-500" style={{ width: `${(answeredCount / total) * 100}%` }} />
      </div>
    </div>
  );

  if (cur.type === "intro") {
    const r = rounds[cur.r]!;
    return (
      <Shell>
        {header}
        <div key={step} className="animate-rise flex flex-1 flex-col justify-center space-y-8 text-center">
          <div className="text-sm tracking-[0.3em] text-gold">{set.unit} {r.number} מתוך {rounds.length}</div>
          <h2 className="font-display text-4xl font-bold">{r.title}</h2>
          <GoldButton onClick={next}>יאללה</GoldButton>
        </div>
      </Shell>
    );
  }

  if (cur.type === "q") {
    const q = questions[cur.i]!;
    const cv = answers[cur.i];
    return (
      <Shell>
        {header}
        <div key={step} className="animate-rise space-y-8">
          <div>
            <div className="text-sm text-gold">שאלה {cur.i + 1} מתוך {total}</div>
            <h2 key={q.text} tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })} className="mt-3 font-display text-3xl font-bold leading-snug outline-none">{q.text}</h2>
            {q.multi && <p className="mt-2 text-sm text-muted-foreground">ניתן לבחור יותר מתשובה אחת.</p>}
          </div>
          <div className="space-y-3">
            {q.options.map((opt, oi) => {
              const sel = Array.isArray(cv) ? cv.includes(oi) : cv === oi;
              return (
                <button
                  key={oi}
                  aria-pressed={sel}
                  onClick={() => {
                    if (q.multi) {
                      setAnswers((a) => a.map((v, j) => {
                        if (j !== cur.i) return v;
                        const list = Array.isArray(v) ? v : [];
                        const n = list.includes(oi) ? list.filter((x) => x !== oi) : [...list, oi].sort();
                        return n.length ? n : null;
                      }));
                      return;
                    }
                    setAnswers((a) => a.map((v, j) => (j === cur.i ? oi : v)));
                    setTimeout(next, 220);
                  }}
                  className={cn(
                    "glass w-full rounded-2xl px-5 py-5 text-right text-lg transition active:scale-[0.98]",
                    sel ? "border-gold bg-gold/15 text-gold shadow-glow" : "hover:border-gold/50",
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {q.multi && <GoldButton disabled={!Array.isArray(cv)} onClick={next}>המשך</GoldButton>}
          {q.optional && (
            <GhostButton
              onClick={() => {
                setAnswers((a) => a.map((v, j) => (j === cur.i ? SKIPPED : v)));
                setTimeout(next, 120);
              }}
              className={cn(cv === SKIPPED && "border-gold text-gold")}
            >
              דילוג על השאלה
            </GhostButton>
          )}
        </div>
      </Shell>
    );
  }

  const missing = answers.findIndex((a) => a === null);
  const hasPrivate = questions.some((qq, i) => qq.private && isUsable(qq, answers[i]));
  return (
    <Shell>
      {header}
      <div className="animate-rise flex flex-1 flex-col justify-center space-y-6 text-center">
        <h2 className="font-display text-4xl">זהו, סיימת את כל השאלות</h2>
        <p className="text-muted-foreground">אחרי השליחה אי אפשר לשנות תשובות.</p>
        {missing >= 0 && (
          <button onClick={() => setStep(steps.findIndex((s) => s.type === "q" && s.i === missing))} className="text-gold underline">
            חסרה תשובה לשאלה {missing + 1} – לחצו לחזרה
          </button>
        )}
        <div className="glass space-y-3 rounded-xl p-4 text-right">
          <div className="font-display text-xl">מה הכי חשוב לך? בחר/י 3 נושאים</div>
          <p className="text-sm text-muted-foreground">({top.length}/3)</p>
          <div className="flex flex-wrap gap-2">
            {questions.filter((qq) => !qq.private).map((qq) => {
              const on = top.includes(qq.id);
              return (
                <button
                  key={qq.id}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && top.length >= 3}
                  onClick={() => setTop((t) => (on ? t.filter((x) => x !== qq.id) : [...t, qq.id]))}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-40",
                    on ? "border-gold bg-gold/20 text-gold" : "border-border text-foreground",
                  )}
                >
                  {on && "★ "}{qq.topic}
                </button>
              );
            })}
          </div>
        </div>
        {hasPrivate && (
          <label className="glass flex items-start gap-3 rounded-xl p-4 text-right">
            <input type="checkbox" checked={shareHealth} onChange={(e) => setShareHealth(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--gold)]" />
            <span>{consentText}</span>
          </label>
        )}
        {err && <p className="text-destructive">{err}</p>}
        <GoldButton
          disabled={missing >= 0 || sending || top.length !== 3}
          onClick={async () => {
            setSending(true);
            setErr("");
            try {
              await onSubmit({ answers: answers as Answer[], shareHealth: hasPrivate && shareHealth, top });
              localStorage.removeItem(storageKey);
            } catch (e) {
              setErr(e instanceof Error && e.message ? e.message : "השליחה נכשלה, נסו שוב");
              setSending(false);
            }
          }}
        >
          {sending ? "שולחים…" : "שליחת התשובות"}
        </GoldButton>
      </div>
    </Shell>
  );
}
