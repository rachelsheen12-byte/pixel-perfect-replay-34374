import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronRight, Copy, Share2, Sparkles } from "lucide-react";
import { z } from "zod";
import { AlexisSays, Brand, GhostButton, GoldButton, Shell } from "@/components/alexis";
import { getGameState, getPersonalSummary, submitAnswers } from "@/lib/game.functions";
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
      { property: "og:description", content: "25 שאלות שיעזרו לנו לגלות אם אנחנו מתאימים. כל אחד עונה לבד ובלי להציץ." },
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
    refetchInterval: (q) => (q.state.data?.myDone && !q.state.data?.results ? 5000 : false),
    refetchIntervalInBackground: true,
    retry: false,
  });
  const otherDoneNotice = useOtherDoneNotice(gameId, query.data);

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
        set={getSet(s.version)}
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
          {s.inviteToken && <InviteButtons gameId={gameId} token={s.inviteToken} name={s.otherName} />}
          {s.role === "a" && <NotifyMe name={s.otherName} />}
        </div>
      </Shell>
    );

  return <Questionnaire gameId={gameId} token={token} state={s} onDone={() => {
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

  useEffect(() => {
    try {
      setSeen(localStorage.getItem(key) === "1");
    } catch {}
  }, [key]);

  useEffect(() => {
    if (s?.role !== "a") return;
    if (!s.results) {
      if (s.myDone) wasWaiting.current = true;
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
    show: s?.role === "a" && !seen,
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
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "שווה לנו להיפגש?", text: `${name}, הזמנתי אותך למשחק של אלקסיס לפני שנפגשים`, url });
      } catch {}
    } else copy();
  };
  return (
    <div className="space-y-3">
      <GoldButton onClick={share} className="flex items-center justify-center gap-2">
        <Share2 className="h-5 w-5" /> שליחת הקישור
      </GoldButton>
      <GhostButton onClick={copy} className="flex items-center justify-center gap-2">
        <Copy className="h-4 w-4" /> {copied ? "הועתק!" : "העתקת הקישור"}
      </GhostButton>
    </div>
  );
}

function Questionnaire({ gameId, token, state, onDone }: { gameId: string; token: string; state: GameState; onDone: () => void }) {
  const key = `alexis:${gameId}:${state.role}`;
  const set = getSet(state.version);
  const { rounds: ROUNDS, questions: QUESTIONS, total: TOTAL } = set;
  const STEPS = useMemo(() => buildSteps(set.rounds), [set]);
  const [answers, setAnswers] = useState<(Answer | null)[]>(() => Array(TOTAL).fill(null));
  const [shareHealth, setShareHealth] = useState(false);
  const [step, setStep] = useState(0);
  const [pre, setPre] = useState<"invite" | "welcome" | null>(state.role === "a" ? "invite" : "welcome");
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

  useEffect(() => window.scrollTo(0, 0), [step, pre]);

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

  if (pre === "welcome")
    return (
      <Shell>
        <Brand />
        <div className="animate-rise space-y-6">
          <p className="text-center font-display text-2xl">
            {state.myName}, <span className="text-gold">{state.otherName}</span> הזמין/ה אותך לשחק
          </p>
          <AlexisSays>
            ברוכים הבאים למשחק שלי. עוד לא נפגשתם וכבר אני נכנסת לכם לעניינים.{" "}
            {set.id === "legacy" ? "בשלושים ושמונה" : "בעשרים וחמש"} השאלות הבאות נגלה אם יש פה
            משהו ששווה פגישה. כל אחד עונה לבד ובלי להציץ. יאללה מתחילים.
          </AlexisSays>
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
          {r.intro && <AlexisSays>{r.intro}</AlexisSays>}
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
  return (
    <Shell>
      {header}
      <div className="animate-rise flex flex-1 flex-col justify-center space-y-6 text-center">
        <h2 className="font-display text-4xl">זהו, סיימת את כל השאלות</h2>
        <p className="text-muted-foreground">אחרי השליחה אי אפשר לשנות תשובות. אפשר עוד לחזור אחורה ולתקן.</p>
        {missing >= 0 && (
          <button onClick={() => setStep(STEPS.findIndex((s) => s.type === "q" && s.i === missing))} className="text-gold underline">
            חסרה תשובה לשאלה {missing + 1} – לחצו לחזרה
          </button>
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
          disabled={missing >= 0 || sending}
          onClick={async () => {
            setSending(true);
            setErr("");
            try {
              await submit({ data: { gameId, token, answers: answers as Answer[], shareHealth: hasPrivate && shareHealth } });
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
  set,
  gameId,
  token,
}: {
  me: string;
  other: string;
  mine: Answer[];
  theirs: Answer[];
  myShare: boolean;
  set: QuestionSet;
  gameId: string;
  token: string;
}) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => compare(mine, theirs, set), [mine, theirs, set]);
  const legacy = set.id === "legacy";
  // The 38-question set ended with "do we want to meet?"; the current set has no such question.
  const end = legacy && mine.length >= 30 && theirs.length >= 30 ? ending(mine[29] as number, theirs[29] as number) : null;
  const hidden = legacy ? roundSummary(items, 6) : { total: 0, similar: 0, gaps: 0, close: 0 };
  const privateQs = set.questions.map((q, i) => ({ q, i })).filter((x) => x.q.private);

  if (!open)
    return (
      <Shell>
        <Brand />
        <div className="animate-rise space-y-6">
          <AlexisSays>
            טוב, שניכם סיימתם ועכשיו מגיע החלק שבשבילו באתם. אני לא הולכת להחליט בשבילכם אם לצאת לדייט, אבל אני בהחלט
            הולכת להראות לכם איפה אתם חושבים אותו דבר ואיפה כדאי לעצור לשיחה לפני שקובעים.
          </AlexisSays>
          <GoldButton onClick={() => setOpen(true)}>לתוצאות</GoldButton>
        </div>
      </Shell>
    );

  return (
    <Shell>
      <Brand />
      <h1 className="animate-rise mb-8 text-center font-display text-4xl">
        {me} <span className="text-gold">&</span> {other}
      </h1>
      <div className="space-y-10">
        {[...BUCKETS].reverse().map((b) => {
          const list = items.filter((x) => x.bucket === b.id);
          return (
            <section key={b.id} className="animate-rise space-y-3">
              <div className={cn("border-r-4 pr-3", b.tone)}>
                <h2 className="font-display text-2xl font-bold">{b.title}</h2>
                <p className="text-sm text-muted-foreground">{b.sub}</p>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">אין כאן נושאים.</p>
              ) : (
                list.map((x) => (
                  <div key={x.question.id} className="glass rounded-xl p-4">
                    <div className="font-medium">{x.question.topic}</div>
                    <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <div className="text-xs text-muted-foreground">{me}</div>
                        <div>{answerText(x.question, x.a)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">{other}</div>
                        <div>{answerText(x.question, x.b)}</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </section>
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

      <PersonalSummaryCard gameId={gameId} token={token} other={other} />

      {end && (
        <div className="glass my-10 rounded-2xl p-6 text-center font-display text-2xl leading-snug">
          {end === "both" && <>שניכם רוצים להיפגש.<br />עכשיו לפחות אתם מגיעים לדייט עם קצת פחות ניחושים.</>}
          {end === "clarify" && <>יש עניין – אבל יש משהו שכדאי לפתוח לפני שקובעים.</>}
          {end === "no" && <>לא כל התאמה צריכה להפוך לדייט.<br />לפעמים לגלות את זה לפני הפגישה זו בדיוק התוצאה הטובה.</>}
        </div>
      )}

      <div className="space-y-6 pb-10">
        <AlexisSays>
          אז מה למדנו? אני לא יכולה להגיד לכם אם תתאהבו, כי אפילו אני עוד לא קיבלתי את הכוח הזה. אבל עכשיו אתם יודעים
          קצת יותר עם מי אתם עומדים להיפגש. ואם שניכם עדיין רוצים את הדייט – לכו להיפגש. את השאר כבר אי אפשר לעשות דרך
          המסך.
        </AlexisSays>
        <a href="/" className="block text-center text-gold underline underline-offset-4">משחק חדש</a>
      </div>
    </Shell>
  );
}

/** AI summary just for this player: match points and follow-up questions, from shared answers only. */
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
