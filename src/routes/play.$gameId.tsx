import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronRight, Copy, Share2, Sparkles } from "lucide-react";
import { z } from "zod";
import { Brand, GhostButton, GoldButton, Shell } from "@/components/alexis";
import { getGameState, getPersonalSummary, getUsageCount, redeemCode, sendFeedback, startCheckout, submitAnswers } from "@/lib/game.functions";
import { GROW_PAYMENT_LINK, PRICE_ILS } from "@/lib/grow";
import { savePendingGame } from "@/lib/pending-game";
import { matchPct, rememberGame } from "@/lib/history";
import { cleanEmail, looksLikeEmail } from "@/lib/email";
import type { PersonalSummary } from "@/lib/summary";
import {
  SKIPPED,
  answerText,
  compare,
  ending,
  getSet,
  isUsable,
  roundSummary,
  type Answer,
  type Bucket,
  type QuestionSet,
} from "@/lib/questions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/play/$gameId")({
  validateSearch: z.object({ t: z.string().optional() }),
  ssr: false,
  head: () => ({
    meta: [
      { title: "המשחק שלכם – לפני הדייט" },
      { name: "description", content: "ענו על 25 השאלות וגלו אם אתם מתאימים, עוד לפני שנפגשים." },
      { property: "og:title", content: "הוזמנת לשחק: לפני הדייט – בואו נדבר תכל׳ס" },
      { property: "og:description", content: "30 שאלות שיעזרו לנו לגלות אם אנחנו מתאימים. כל אחד עונה לבד ובלי להציץ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Play,
});

type Step = { type: "intro"; r: number } | { type: "q"; i: number } | { type: "outro"; r: number } | { type: "review" };

function buildSteps(rounds: QuestionSet["rounds"]): Step[] {
  const s: Step[] = [];
  let i = 0;
  rounds.forEach((round, r) => {
    s.push({ type: "intro", r });
    round.questions.forEach(() => s.push({ type: "q", i: i++ }));
    if (round.outro) s.push({ type: "outro", r });
  });
  s.push({ type: "review" });
  return s;
}

function Play() {
  const { gameId } = Route.useParams();
  const { t: token = "" } = Route.useSearch();
  const fetchState = useServerFn(getGameState);
  const query = useQuery({
    queryKey: ["game", gameId, token],
    queryFn: () => fetchState({ data: { gameId, token } }),
    // Poll while waiting for the other player, and on the free results so a payment opens the full game for both.
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d) return false;
      if (d.myDone && !d.results) return 5000;
      if (!d.paid && d.results) return d.checkoutPending ? 3000 : 6000;
      return false;
    },
    refetchIntervalInBackground: true,
    retry: false,
  });
  const otherDoneNotice = useOtherDoneNotice(`${gameId}:${query.data?.stage ?? ""}`, query.data);
  // Every game opened on this device goes into "המשחקים שלי" on the start screen.
  const d = query.data;
  useEffect(() => {
    if (d && token) rememberGame({ id: gameId, token, me: d.myName, other: d.otherName, trial: !d.paid });
  }, [gameId, token, d?.myName, d?.otherName, d?.paid]);

  if (query.isLoading)
    return (
      <Shell className="items-center justify-center">
        <span className="font-display text-gold animate-breathe text-2xl">אלקסיס…</span>
      </Shell>
    );
  if (query.error || !query.data)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <p className="font-display text-2xl">הקישור הזה לא מוביל לשום משחק.</p>
        <a href="/" className="mt-6 text-gold underline">למשחק חדש</a>
      </Shell>
    );

  const s = query.data;
  const set = getSet(s.version);
  if (s.results && otherDoneNotice.show)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <div className="animate-rise space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-gold/50">
            <Bell className="h-7 w-7 text-gold" />
          </div>
          <h1 className="font-display text-4xl">הצד השני סיים לענות</h1>
          <p className="text-xl">{s.otherName} סיים/ה, והתוצאות מחכות לכם.</p>
          <GoldButton onClick={otherDoneNotice.dismiss}>לצפייה בתוצאות</GoldButton>
        </div>
      </Shell>
    );
  if (s.results)
    return (
      <Results
        me={s.myName}
        other={s.otherName}
        mine={s.results.mine}
        theirs={s.results.theirs}
        myShare={s.results.myShare}
        myTop={s.results.myTop}
        theirTop={s.results.theirTop}
        feedbackSent={s.feedbackSent}
        set={set}
        checkoutPending={s.checkoutPending}
        gameId={gameId}
        token={token}
      />
    );
  if (s.myDone)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <div className="animate-rise space-y-6">
          <h1 className="font-display text-4xl">סיימת.</h1>
          <p className="text-xl">עכשיו אנחנו מחכים ל{s.otherName}.</p>
          <p className="text-muted-foreground">אלקסיס לא מגלה שום דבר עד ששניכם מסיימים.</p>
          <div className="mx-auto h-2 w-2 rounded-full bg-gold animate-breathe" />
          <GhostButton onClick={() => query.refetch()} disabled={query.isFetching}>
            {query.isFetching ? "בודקים…" : `בדיקה אם ${s.otherName} סיים/ה`}
          </GhostButton>
          {s.inviteToken && <InviteButtons gameId={gameId} token={s.inviteToken} name={s.otherName} />}
          <NotifyMe name={s.otherName} />
        </div>
      </Shell>
    );

  return <Questionnaire key={s.stage} gameId={gameId} token={token} state={s} set={set} onDone={() => {
        // Finishing second means the results open right away, with no "other side finished" alert.
        if (s.otherDone) otherDoneNotice.dismiss();
        query.refetch();
      }} />;
}

type GameState = Awaited<ReturnType<typeof getGameState>>;

/**
 * Tells the game's creator when the invited player finishes: an in-app screen with a button to the
 * results (shown once per game), plus a phone/browser notification if they allowed it.
 */
function useOtherDoneNotice(gameId: string, s: GameState | undefined) {
  const key = `alexis:${gameId}:results-seen`;
  const [seen, setSeen] = useState(true);
  const wasWaiting = useRef(false);
  // Only someone who was left waiting gets the "other side finished" screen; the one who finished second goes straight to results.
  const wasWaitingEver = useRef(false);

  useEffect(() => {
    try {
      setSeen(localStorage.getItem(key) === "1");
    } catch {}
  }, [key]);

  // Whoever finished first, a or b, is told when the other side finishes.
  useEffect(() => {
    if (!s) return;
    if (!s.results) {
      if (s.myDone) {
        wasWaiting.current = true;
        wasWaitingEver.current = true;
      }
      return;
    }
    if (!wasWaiting.current) return;
    wasWaiting.current = false;
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        const n = new Notification("הצד השני סיים לענות", { body: "לחצו לצפייה בתוצאות", tag: `alexis-${gameId}` });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch {}
    }
  }, [s, gameId]);

  return {
    show: !!s && wasWaitingEver.current && !seen,
    dismiss: () => {
      try {
        localStorage.setItem(key, "1");
      } catch {}
      setSeen(true);
    },
  };
}

function NotifyMe({ name }: { name: string }) {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  useEffect(() => {
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);
  if (perm === "unsupported" || perm === "denied") return null;
  if (perm === "granted")
    return <p className="text-sm text-muted-foreground">נשלח לך התראה כש{name} מסיים/ת לענות.</p>;
  return (
    <button
      onClick={async () => setPerm(await Notification.requestPermission())}
      className="mx-auto flex items-center gap-2 text-gold underline underline-offset-4"
    >
      <Bell className="h-4 w-4" /> קבלת התראה כש{name} מסיים/ת
    </button>
  );
}

function inviteUrl(gameId: string, token: string) {
  return `${window.location.origin}/play/${gameId}?t=${token}`;
}

function InviteButtons({ gameId, token, name }: { gameId: string; token: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const url = inviteUrl(gameId, token);
  const text = `${name}, הזמנתי אותך למשחק של אלקסיס לפני שנפגשים. נכנסים ללינק ועונים על השאלות: ${url}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <div className="space-y-3">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25d366] px-6 py-4 text-lg font-medium text-white shadow-lg transition active:scale-[0.98]"
      >
        <Share2 className="h-5 w-5" /> שליחה בוואטסאפ
      </a>
      <GhostButton onClick={copy} className="flex items-center justify-center gap-2">
        <Copy className="h-4 w-4" /> {copied ? "ההזמנה הועתקה!" : "העתקת ההזמנה"}
      </GhostButton>
    </div>
  );
}

function Questionnaire({ gameId, token, state, set, onDone }: { gameId: string; token: string; state: GameState; set: QuestionSet; onDone: () => void }) {
  const key = `alexis:${gameId}:${state.role}:${state.stage}`;
  const { rounds: ROUNDS, questions: QUESTIONS, total: TOTAL } = set;
  const STEPS = useMemo(() => buildSteps(set.rounds), [set]);
  const [answers, setAnswers] = useState<(Answer | null)[]>(() => Array(TOTAL).fill(null));
  const [shareHealth, setShareHealth] = useState(false);
  const [top, setTop] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [pre, setPre] = useState<"invite" | "welcome" | "unlocked" | null>(
    state.stage === "full" && state.playedTrial ? "unlocked" : state.role === "a" ? "invite" : "welcome",
  );
  const [hydrated, setHydrated] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const submit = useServerFn(submitAnswers);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved?.answers?.length === TOTAL) {
        setAnswers(saved.answers);
        setStep(saved.step ?? 0);
        setPre(saved.pre ?? null);
      }
    } catch {}
    setHydrated(true);
  }, [key]);

  useEffect(() => {
    if (hydrated) localStorage.setItem(key, JSON.stringify({ answers, step, pre }));
  }, [answers, step, pre, hydrated, key]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, pre]);

  if (!hydrated) return null;

  if (pre === "invite")
    return (
      <Shell className="justify-center">
        <Brand />
        <div className="animate-rise space-y-6 text-center">
          <h1 className="font-display text-4xl leading-tight">עכשיו תורו/ה של {state.otherName}</h1>
          <p className="text-lg">שלחו את הקישור ל{state.otherName}.</p>
          <p className="text-muted-foreground">התשובות שלך נשארות מוסתרות עד ששניכם מסיימים.</p>
          {state.inviteToken && <InviteButtons gameId={gameId} token={state.inviteToken} name={state.otherName} />}
          <button onClick={() => setPre(null)} className="pt-4 text-gold underline underline-offset-4">
            שלחתי – אני מתחיל/ה לענות
          </button>
        </div>
      </Shell>
    );

  if (pre === "unlocked")
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <div className="animate-rise space-y-6">
          <Sparkles className="mx-auto h-10 w-10 text-gold" />
          <h1 className="font-display text-4xl leading-tight">המשחק המלא נפתח</h1>
          <p className="text-lg">עכשיו השאלות המעמיקות. {TOTAL} שאלות, ובסוף התאמה וסיכום חדשים לשניכם.</p>
          <GoldButton onClick={() => setPre(null)}>ממשיכים</GoldButton>
        </div>
      </Shell>
    );

  if (pre === "welcome")
    return (
      <Shell>
        <Brand />
        <div className="animate-rise space-y-6">
          <p className="text-center font-display text-2xl">
            {state.myName}, <span className="text-gold">{state.otherName}</span> הזמין/ה אותך לשחק
          </p>
          <GoldButton onClick={() => setPre(null)}>מתחילים</GoldButton>
        </div>
      </Shell>
    );

  const cur = STEPS[step]!;
  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));
  const answeredCount = answers.filter((a) => a !== null).length;

  const header = (
    <div className="mb-8 space-y-3">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        {step > 0 ? (
          <button onClick={back} className="flex items-center gap-1 text-gold">
            <ChevronRight className="h-4 w-4" /> הקודם
          </button>
        ) : (
          <span />
        )}
        <span>{answeredCount} / {TOTAL}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div className="bg-gold-gradient h-full transition-all duration-500" style={{ width: `${(answeredCount / TOTAL) * 100}%` }} />
      </div>
    </div>
  );

  if (cur.type === "intro") {
    const r = ROUNDS[cur.r]!;
    return (
      <Shell>
        {header}
        <div key={step} className="animate-rise flex flex-1 flex-col justify-center space-y-8">
          <div className="text-center">
            <div className="text-sm tracking-[0.3em] text-gold">{set.unit} {r.number} מתוך {ROUNDS.length}</div>
            <h2 className="mt-3 font-display text-4xl font-bold">{r.title}</h2>
          </div>
          <GoldButton onClick={next}>יאללה</GoldButton>
        </div>
      </Shell>
    );
  }

  if (cur.type === "outro") {
    return (
      <Shell>
        {header}
        <div key={step} className="animate-rise flex flex-1 flex-col justify-center space-y-10 text-center">
          <p className="font-display text-3xl leading-snug">{ROUNDS[cur.r]!.outro}</p>
          <GoldButton onClick={next}>לסבב הבא</GoldButton>
        </div>
      </Shell>
    );
  }

  if (cur.type === "q") {
    const q = QUESTIONS[cur.i]!;
    const round = ROUNDS.find((r) => r.questions.includes(q))!;
    return (
      <Shell>
        {header}
        <div key={step} className="animate-rise space-y-8">
          <div>
            <div className="text-sm text-gold">
              {set.unit} {round.number} · שאלה {cur.i + 1} מתוך {TOTAL}
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold leading-snug">{q.text}</h2>
            {q.multi && <p className="mt-2 text-sm text-muted-foreground">ניתן לבחור יותר מתשובה אחת.</p>}
          </div>
          <div className="space-y-3">
            {q.options.map((opt, oi) => {
              const cv = answers[cur.i];
              const sel = Array.isArray(cv) ? cv.includes(oi) : cv === oi;
              return (
                <button
                  key={oi}
                  onClick={() => {
                    if (q.multi) {
                      setAnswers((a) =>
                        a.map((v, j) => {
                          if (j !== cur.i) return v;
                          const list = Array.isArray(v) ? v : [];
                          const nextList = list.includes(oi) ? list.filter((x) => x !== oi) : [...list, oi].sort();
                          return nextList.length ? nextList : null;
                        }),
                      );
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
          {q.multi && (
            <GoldButton disabled={!Array.isArray(answers[cur.i])} onClick={next}>
              המשך
            </GoldButton>
          )}
          {q.optional && (
            <GhostButton
              onClick={() => {
                setAnswers((a) => a.map((v, j) => (j === cur.i ? SKIPPED : v)));
                setTimeout(next, 120);
              }}
              className={cn(answers[cur.i] === SKIPPED && "border-gold text-gold")}
            >
              דילוג על השאלה
            </GhostButton>
          )}
        </div>
      </Shell>
    );
  }

  // review
  const missing = answers.findIndex((a) => a === null);
  const hasPrivate = QUESTIONS.some((qq, i) => qq.private && isUsable(qq, answers[i]));
  const needTop = (set.id === "v2" || set.id === "v3") && !set.trial;
  const topChoices = QUESTIONS.filter((qq) => !qq.private);
  return (
    <Shell>
      {header}
      <div className="animate-rise flex flex-1 flex-col justify-center space-y-6 text-center">
        <h2 className="font-display text-4xl">{set.trial ? "סיימת את שאלות הפתיחה" : "זהו, סיימת את כל השאלות"}</h2>
        <p className="text-muted-foreground">אחרי השליחה אי אפשר לשנות תשובות. אפשר עוד לחזור אחורה ולתקן.</p>
        {missing >= 0 && (
          <button onClick={() => setStep(STEPS.findIndex((s) => s.type === "q" && s.i === missing))} className="text-gold underline">
            חסרה תשובה לשאלה {missing + 1} – לחצו לחזרה
          </button>
        )}
        {needTop && (
          <div className="glass space-y-3 rounded-xl p-4 text-right">
            <div className="font-display text-xl">מה הכי חשוב לך? בחר/י 3 נושאים</div>
            <p className="text-sm text-muted-foreground">הסיכום האישי ישים דגש על הנושאים האלה. ({top.length}/3)</p>
            <div className="flex flex-wrap gap-2">
              {topChoices.map((qq) => {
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
        )}
        {hasPrivate && (
          <label className="glass flex items-start gap-3 rounded-xl p-4 text-right">
            <input
              type="checkbox"
              checked={shareHealth}
              onChange={(e) => setShareHealth(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[var(--gold)]"
            />
            <span>
              אני מסכים/ה ש{state.otherName} יראה/תראה את התשובות שלי על בריאות ורווחה אישית.
              <span className="block text-sm text-muted-foreground">בלי הסכמה הן לא יוצגו. הן גם לא נכללות בחישוב ההתאמה.</span>
            </span>
          </label>
        )}
        {err && <p className="text-destructive">{err}</p>}
        <GoldButton
          disabled={missing >= 0 || sending || (needTop && top.length !== 3)}
          onClick={async () => {
            setSending(true);
            setErr("");
            try {
              await submit({ data: { gameId, token, answers: answers as Answer[], shareHealth: hasPrivate && shareHealth, top: needTop ? top : undefined } });
              localStorage.removeItem(key);
              onDone();
            } catch {
              setErr("השליחה נכשלה, נסו שוב");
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

const BUCKETS: { id: Bucket; title: string; sub: string; tone: string }[] = [
  { id: "common", title: "יש ביניכם בסיס משותף", sub: "כאן אתם חושבים די אותו דבר.", tone: "border-sage/50 text-sage" },
  { id: "talk", title: "כדאי לדבר לפני הדייט", sub: "לא בהכרח סיבה לוותר, אבל שווה שיחה.", tone: "border-gold/50 text-gold" },
  { id: "skip", title: "אל תדלגו על זה", sub: "פערים משמעותיים בנושאים שבאמת חשובים.", tone: "border-wine text-accent-foreground" },
];

function Results({
  me,
  other,
  mine,
  theirs,
  myShare,
  myTop,
  theirTop,
  feedbackSent,
  set,
  checkoutPending,
  gameId,
  token,
}: {
  checkoutPending: boolean;
  myTop: number[];
  theirTop: number[];
  feedbackSent: boolean;
  me: string;
  other: string;
  mine: Answer[];
  theirs: Answer[];
  myShare: boolean;
  set: QuestionSet;
  gameId: string;
  token: string;
}) {
  const items = useMemo(() => compare(mine, theirs, set), [mine, theirs, set]);
  const legacy = set.id === "legacy";
  // The 38-question set ended with "do we want to meet?"; the current set has no such question.
  const end = legacy && mine.length >= 30 && theirs.length >= 30 ? ending(mine[29] as number, theirs[29] as number) : null;
  const hidden = legacy ? roundSummary(items, 6) : { total: 0, similar: 0, gaps: 0, close: 0 };
  const privateQs = set.questions.map((q, i) => ({ q, i })).filter((x) => x.q.private);

  const counts = BUCKETS.map((b) => ({ ...b, n: items.filter((x) => x.bucket === b.id).length }));
  const pct = matchPct(items.map((x) => x.bucket));
  useEffect(() => {
    rememberGame({ id: gameId, token, me, other, trial: !!set.trial, pct });
  }, [gameId, token, me, other, set.trial, pct]);

  return (
    <Shell>
      <Brand />
      <h1 className="animate-rise text-center font-display text-3xl font-bold">מה {other} ענה/תה</h1>
      <p className="mb-6 mt-2 text-center text-sm text-muted-foreground">כל שאלה, והתשובה של {other} מול התשובה שלך.</p>

      <div className="mb-6 text-center">
        <div className="font-display text-7xl leading-none text-gold-gradient" dir="ltr">{pct}%</div>
        <div className="mt-2 text-sm font-medium text-wine">{set.trial ? "התאמה בשאלות הראשונות" : "התאמה כוללת"}</div>
      </div>

      {(myTop.length > 0 || theirTop.length > 0) && (
        <div className="mb-6 grid grid-cols-2 gap-2 text-sm">
          {[[`הכי חשוב לך`, myTop], [`הכי חשוב ל${other}`, theirTop]].map(([label, ids]) => (
            <div key={label as string} className="glass rounded-xl p-3">
              <div className="mb-1 text-xs text-gold">★ {label as string}</div>
              {(ids as number[]).length === 0 ? <div className="text-muted-foreground">לא נבחר</div> :
                (ids as number[]).map((id) => <div key={id}>{set.questions.find((q) => q.id === id)?.topic}</div>)}
            </div>
          ))}
        </div>
      )}

      <div className="mb-8 grid grid-cols-3 gap-2 text-center">
        {counts.map((b) => (
          <div key={b.id} className={cn("glass rounded-xl border-t-4 p-3", b.tone)}>
            <div className="font-display text-3xl">{b.n}</div>
            <div className="mt-1 text-xs leading-tight text-foreground">{b.title}</div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {items.map((x, n) => {
          const b = BUCKETS.find((bb) => bb.id === x.bucket)!;
          return (
            <div key={x.question.id} className={cn("glass animate-rise rounded-xl border-r-4 p-4", b.tone)}>
              <div className="text-xs text-muted-foreground">
                שאלה {n + 1} · {x.question.topic}
                {myTop.includes(x.question.id) && <span className="text-gold"> · ★ חשוב לך</span>}
                {theirTop.includes(x.question.id) && <span className="text-gold"> · ★ חשוב ל{other}</span>}
              </div>
              <div className="mt-1 font-medium text-foreground">{x.question.text}</div>
              <div className="mt-3 rounded-lg bg-gold/10 p-3">
                <div className="text-xs text-gold">{other} ענה/תה:</div>
                <div className="mt-0.5 text-base font-semibold text-foreground">{answerText(x.question, x.b)}</div>
              </div>
              <div className="mt-2 px-3 text-sm text-muted-foreground">
                התשובה שלך: <span className="text-foreground">{answerText(x.question, x.a)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {hidden.total > 0 && (
        <section className="animate-rise mt-10 space-y-4">
          <div className="border-r-4 border-gold/50 pr-3 text-gold">
            <h2 className="font-display text-2xl font-bold">הנושאים שלא תמיד מדברים עליהם</h2>
            <p className="text-sm text-muted-foreground">אין פה תשובות נכונות – רק כמה אתם קרובים.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="glass rounded-xl p-4">
              <div className="font-display text-4xl text-sage">{hidden.similar}</div>
              <div className="mt-1 text-sm">תשובות דומות</div>
            </div>
            <div className="glass rounded-xl p-4">
              <div className="font-display text-4xl text-gold">{hidden.gaps}</div>
              <div className="mt-1 text-sm">פערים משמעותיים</div>
            </div>
          </div>
          <p className="text-center text-sm text-muted-foreground">
            מתוך {hidden.total} שאלות{hidden.close > 0 && ` · ${hidden.close} עם הבדלים קטנים`}
          </p>
        </section>
      )}

      {privateQs.length > 0 && (
        <section className="animate-rise mt-10 space-y-3">
          <div className="border-r-4 border-gold/50 pr-3 text-gold">
            <h2 className="font-display text-2xl font-bold">בריאות ורווחה אישית</h2>
            <p className="text-sm text-muted-foreground">לא נכלל בחישוב ההתאמה. מוצג רק למי שהסכים/ה לשתף.</p>
          </div>
          {privateQs.map(({ q, i }) => (
            <div key={q.id} className="glass rounded-xl p-4">
              <div className="font-medium">{q.topic}</div>
              <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">{me}{!myShare && " (רק את/ה רואה)"}</div>
                  <div>{answerText(q, mine[i])}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{other}</div>
                  <div>{answerText(q, theirs[i])}</div>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* After the five free questions: a clear verdict from the answers themselves. After the full game: Alexis's AI summary. */}
      {set.trial ? <TrialVerdict items={items} other={other} /> : <PersonalSummaryCard gameId={gameId} token={token} other={other} />}
      {set.trial ? (
        <UpgradeCard gameId={gameId} token={token} other={other} pending={checkoutPending} />
      ) : (
        <FeedbackCard gameId={gameId} token={token} sent={feedbackSent} />
      )}

      {end && (
        <div className="glass my-10 rounded-2xl p-6 text-center font-display text-2xl leading-snug">
          {end === "both" && <>שניכם רוצים להיפגש.<br />עכשיו לפחות אתם מגיעים לדייט עם קצת פחות ניחושים.</>}
          {end === "clarify" && <>יש עניין – אבל יש משהו שכדאי לפתוח לפני שקובעים.</>}
          {end === "no" && <>לא כל התאמה צריכה להפוך לדייט.<br />לפעמים לגלות את זה לפני הפגישה זו בדיוק התוצאה הטובה.</>}
        </div>
      )}

      <div className="space-y-6 pb-10 pt-6">
        <a
          href="/?new=1"
          className="glass block rounded-2xl border-2 border-wine p-5 text-center font-display text-xl text-wine shadow-[0_5px_0_var(--wine)]"
        >
          שליחה לפרטנר חדש
        </a>
      </div>
    </Shell>
  );
}

/** AI summary just for this player: match points and follow-up questions, from shared answers only. */
/** The free stage's bottom line: what does not fit and why, straight from the two sets of answers. */
function TrialVerdict({ items, other }: { items: ReturnType<typeof compare>; other: string }) {
  const gaps = items.filter((x) => x.bucket === "skip");
  const talk = items.filter((x) => x.bucket === "talk");
  const line = (x: (typeof items)[number]) => (
    <li key={x.question.id} className="rounded-xl bg-muted/60 p-3">
      <div className="font-bold">{x.question.topic}</div>
      <div className="text-sm">
        את/ה: {answerText(x.question, x.a)}
        <br />
        {other}: {answerText(x.question, x.b)}
      </div>
    </li>
  );
  // Every answer the same: celebrate before asking about the full game.
  const perfect = items.length > 0 && !gaps.length && !talk.length;
  if (perfect)
    return (
      <section className="glass animate-rise relative mt-10 overflow-hidden rounded-2xl p-6 text-center">
        <Confetti />
        <div className="relative space-y-3">
          <div className="text-5xl" aria-hidden="true">🎉</div>
          <h2 className="font-display text-4xl text-gold-gradient">וואו! התאמה מלאה</h2>
          <p className="text-xl font-bold">בכל {items.length} השאלות החשובות עניתם בדיוק אותו דבר.</p>
          <p className="text-muted-foreground">זה לא קורה הרבה. נראה שיש על מה לבנות.</p>
          <p className="border-t border-border pt-4 font-display text-xl">ממשיכים לשאלון המלא?</p>
        </div>
      </section>
    );
  const headline = gaps.length
    ? `לא מתאים${gaps.length > 1 ? "ים" : ""} ב${gaps.length === 1 ? "נושא אחד" : `־${gaps.length} נושאים`} חשוב${gaps.length > 1 ? "ים" : ""}`
    : talk.length
      ? "מתאימים ברוב הדברים, עם נקודה לבדוק"
      : "מתאימים בכל השאלות החשובות";
  return (
    <section className="glass animate-rise mt-10 space-y-4 rounded-2xl p-6 text-right">
      <h2 className="text-center font-display text-3xl">השורה התחתונה</h2>
      <p className={cn("text-center text-xl font-bold", gaps.length ? "text-gold" : "text-sage")}>{headline}</p>
      {gaps.length > 0 && (
        <div className="space-y-2">
          <p className="font-bold">מה לא מתאים ביניכם:</p>
          <p className="text-sm text-muted-foreground">בנושאים האלה אתם רוצים דברים שונים מהותית. זה בדרך כלל לא משהו שמתפשרים עליו.</p>
          <ul className="space-y-2">{gaps.map(line)}</ul>
        </div>
      )}
      {talk.length > 0 && (
        <div className="space-y-2">
          <p className="font-bold">מה שווה לבדוק:</p>
          <p className="text-sm text-muted-foreground">לא זהה, אבל קרוב. כדאי לשאול את {other} מה בדיוק התכוון/ה.</p>
          <ul className="space-y-2">{talk.map(line)}</ul>
        </div>
      )}
      {!gaps.length && !talk.length && <p className="text-center">בכל חמש השאלות עניתם אותו דבר. יש על מה לבנות.</p>}
      <p className="border-t border-border pt-4 text-center font-display text-xl">
        {gaps.length ? "למרות הפער, רוצים בכל זאת להמשיך למשחק המלא?" : "רוצים להמשיך למשחק המלא?"}
      </p>
    </section>
  );
}

/** A short burst of falling paper in the game's colours; still under reduced motion. */
function Confetti() {
  const colors = ["var(--gold)", "var(--wine)", "var(--yellow)", "var(--sage)"];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 9) * 0.18}s`,
            animationDuration: `${2.4 + (i % 5) * 0.35}s`,
            transform: `rotate(${i * 23}deg)`,
          }}
        />
      ))}
    </div>
  );
}

function PersonalSummaryCard({ gameId, token, other }: { gameId: string; token: string; other: string }) {
  const fetchSummary = useServerFn(getPersonalSummary);
  const [summary, setSummary] = useState<PersonalSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (refresh = false) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetchSummary({ data: { gameId, token, refresh } });
      if (r.summary) setSummary(r.summary);
      setError(r.error);
    } catch {
      setError("לא הצלחנו לכתוב את הסיכום. נסו שוב.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="animate-rise mt-10 space-y-4">
      <div className="border-r-4 border-gold/50 pr-3 text-gold">
        <h2 className="font-display text-2xl font-bold">הסיכום האישי שלך</h2>
        <p className="text-sm text-muted-foreground">רק את/ה רואה אותו. נכתב רק מהתשובות ששניכם הסכמתם לשתף.</p>
      </div>
      {summary ? (
        <div className="glass space-y-5 rounded-2xl p-5">
          <div>
            <h3 className="mb-2 font-display text-xl text-sage">איפה אתם מתאימים</h3>
            <ul className="list-disc space-y-1.5 pr-5 text-sm leading-relaxed">
              {summary.matches.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-display text-xl text-gold">שאלות לשיחה עם {other}</h3>
            <ul className="list-disc space-y-1.5 pr-5 text-sm leading-relaxed">
              {summary.questions.map((q, i) => <li key={i}>{q}</li>)}
            </ul>
          </div>
          <GhostButton onClick={() => run(true)} disabled={busy}>{busy ? "כותבת…" : "לכתוב סיכום חדש"}</GhostButton>
        </div>
      ) : (
        <GoldButton onClick={() => run()} disabled={busy} className="flex items-center justify-center gap-2">
          <Sparkles className="h-5 w-5" />
          {busy ? "אלקסיס כותבת לך סיכום…" : "לסיכום אישי מאלקסיס"}
        </GoldButton>
      )}
      {error && <p className="text-center text-sm text-muted-foreground">{error}</p>}
    </section>
  );
}

/** Asks each player what they thought of the game. */
function FeedbackCard({ gameId, token, sent }: { gameId: string; token: string; sent: boolean }) {
  const send = useServerFn(sendFeedback);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [done, setDone] = useState(sent);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const usage = useServerFn(getUsageCount);
  const { data: used } = useQuery({ queryKey: ["usage-count"], queryFn: () => usage() });
  const usedLine = used ? (
    <p className="text-sm text-muted-foreground">כבר {used.count.toLocaleString("he-IL")} זוגות שיחקו במשחק</p>
  ) : null;
  if (done)
    return (
      <div className="glass mt-10 space-y-2 rounded-2xl p-6 text-center">
        <p className="font-display text-xl">תודה על חוות הדעת!</p>
        {usedLine}
      </div>
    );
  return (
    <section className="glass mt-10 space-y-4 rounded-2xl p-6 text-center">
      <h2 className="font-display text-2xl">איך היה המשחק?</h2>
      {usedLine}
      <div className="flex justify-center gap-2" dir="ltr">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} כוכבים`} onClick={() => setStars(n)}
            className={cn("text-4xl transition", n <= stars ? "text-gold" : "text-muted-foreground/40")}>
            ★
          </button>
        ))}
      </div>
      <textarea value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} rows={3}
        placeholder="מה אהבת? מה כדאי לשפר? (לא חובה)"
        className="glass w-full rounded-xl px-4 py-3 text-foreground outline-none focus:ring-2 focus:ring-ring" />
      {err && <p className="text-sm text-destructive">{err}</p>}
      <GoldButton disabled={!stars || busy} onClick={async () => {
        setBusy(true); setErr("");
        try { await send({ data: { gameId, token, stars, text } }); setDone(true); }
        catch { setErr("השליחה נכשלה, נסו שוב"); setBusy(false); }
      }}>{busy ? "שולחים…" : "שליחת חוות דעת"}</GoldButton>
    </section>
  );
}

/** End of the free stage: pay with Grow (or enter an access code) to open the deeper questions for both players. */
function UpgradeCard({ gameId, token, other, pending }: { gameId: string; token: string; other: string; pending: boolean }) {
  const checkout = useServerFn(startCheckout);
  const redeem = useServerFn(redeemCode);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pay = async () => {
    const cleaned = cleanEmail(email);
    if (!looksLikeEmail(cleaned)) {
      setErr("כתבו כתובת מייל תקינה. צריך להשתמש באותו מייל גם בדף התשלום.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await checkout({ data: { gameId, token, email: cleaned } });
      if (r.error) {
        setErr(r.error);
        setBusy(false);
        return;
      }
      // Grow returns the buyer to /paid, which sends them back into this game.
      savePendingGame(gameId, token);
      window.location.href = GROW_PAYMENT_LINK;
    } catch {
      setErr("משהו השתבש, נסו שוב");
      setBusy(false);
    }
  };

  const useCode = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await redeem({ data: { gameId, token, code } });
      if (r.error) setErr(r.error);
    } catch {
      setErr("משהו השתבש, נסו שוב");
    }
    setBusy(false);
  };

  return (
    <section className="glass animate-rise mt-10 space-y-4 rounded-2xl border border-gold/40 p-6 text-center">
      <h2 className="font-display text-3xl">לשלוח ל{other} את המשחק המלא?</h2>
      <p className="text-muted-foreground">
        השאלות המעמיקות: זוגיות, כסף, ילדים, אורח חיים ועוד. {PRICE_ILS} ש״ח פותחים את המשחק המלא לך ול{other}, באותו לינק ששלחת, עם התאמה וסיכום חדשים בסוף.
      </p>
      {pending && (
        <p className="rounded-xl bg-gold/10 p-3 text-sm">
          מחכים לאישור התשלום מגרואו. המשחק המלא ייפתח כאן לבד ברגע שהתשלום יאושר.
        </p>
      )}
      <input
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        type="email"
        dir="ltr"
        autoComplete="email"
        maxLength={120}
        placeholder="name@example.com"
        aria-label="כתובת מייל"
        className="glass w-full rounded-xl px-4 py-4 text-center text-lg text-foreground outline-none focus:ring-2 focus:ring-ring"
      />
      <p className="text-xs text-muted-foreground">השתמשו <strong>באותו מייל</strong> גם בדף התשלום. אחרי התשלום תחזרו ישר למשחק.</p>
      <GoldButton disabled={busy} onClick={pay}>
        {busy ? "עוברים לתשלום…" : `לתשלום ${PRICE_ILS} ש״ח`}
      </GoldButton>
      {showCode ? (
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            maxLength={20}
            placeholder="קוד כניסה"
            aria-label="קוד כניסה"
            className="glass min-w-0 flex-1 rounded-xl px-4 py-3 text-center tracking-widest text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <GhostButton disabled={busy || !code.trim()} onClick={useCode} className="w-auto px-5">
            אישור
          </GhostButton>
        </div>
      ) : (
        <button type="button" onClick={() => setShowCode(true)} className="text-sm text-gold underline underline-offset-4">
          יש לי קוד
        </button>
      )}
      {err && <p className="text-sm text-destructive">{err}</p>}
    </section>
  );
}
