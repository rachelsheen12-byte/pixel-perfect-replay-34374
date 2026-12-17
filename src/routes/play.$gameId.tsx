import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronRight, Copy, Share2, Sparkles } from "lucide-react";
import { z } from "zod";
import { Brand, GhostButton, GoldButton, Shell } from "@/components/alexis";
import { findPaidGame, markSeen, openAfterReturn, getGameState, getUsageCount, redeemCode, sendFeedback, startCheckout, submitAnswers } from "@/lib/game.functions";
import { GROW_PAYMENT_LINK, PRICE_ILS } from "@/lib/grow";
import { PILOT } from "@/lib/pilot";
import { savePendingGame } from "@/lib/pending-game";
import { matchPct, myGames, rememberGame } from "@/lib/history";
import { ConsentCheck, LegalLinks } from "@/components/legal-page";
import { MyGames } from "@/components/my-games";
import { cleanEmail, looksLikeEmail } from "@/lib/email";
import type { PersonalSummary } from "@/lib/summary";
import {
  NOT_SHARED,
  SKIPPED,
  answerText,
  compare,
  ending,
  getSet,
  isUsable,
  type Answer,
  type Bucket,
  type QuestionSet,
} from "@/lib/questions";
import { cn } from "@/lib/utils";
import { keepMine, keyFromAddress, keyHash, readMine, seal, unseal } from "@/lib/e2e";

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
    queryFn: () => fetchState({ data: { gameId, token } }).then((d) => openResults(gameId, d)),
    // Poll while waiting for the other player, and on the free results so a payment opens the full game for both.
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d) return false;
      if (d.myDone && !d.results) return 5000;
      // While a payment is on its way, check every second so the full game opens the moment Grow confirms it.
      if (!d.paid && d.results) return d.checkoutPending || d.otherPaying ? 1000 : 6000;
      return false;
    },
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: false,
  });
  // "Not paid yet" on the payment-wait screen: back to the free results for this visit.
  const [skipPayWait, setSkipPayWait] = useState(false);
  // Coming back from Grow's page: check the payment at once instead of waiting for the next poll.
  useEffect(() => {
    const now = () => {
      if (document.visibilityState === "visible") void query.refetch();
    };
    document.addEventListener("visibilitychange", now);
    window.addEventListener("pageshow", now);
    return () => {
      document.removeEventListener("visibilitychange", now);
      window.removeEventListener("pageshow", now);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shownRef = useRef<GameState | null>(null);
  const otherDoneNotice = useOtherDoneNotice(`${gameId}:${query.data?.stage ?? ""}`, query.data);
  // Every game opened on this device goes into "המשחקים שלי" on the start screen.
  const d = query.data;
  useEffect(() => {
    if (d && token && !d.wiped) {
      rememberGame({ id: gameId, token, me: d.myName, other: d.otherName, trial: !d.paid });
      // Someone who joined by invitation also gets their name remembered, for their own next game.
      try {
        if (!localStorage.getItem("alexis:myname")) localStorage.setItem("alexis:myname", d.myName);
      } catch {
        /* storage blocked */
      }
    }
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

  // Results already on screen stay there for this visit even after the game is wiped (the other player saw them too).
  if (query.data.results) shownRef.current = query.data;
  const s = query.data.wiped && shownRef.current ? shownRef.current : query.data;
  const set = getSet(s.version);
  if (s.wiped)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <div className="animate-rise space-y-5">
          <h1 className="font-display text-3xl">התוצאות נמחקו</h1>
          <p className="text-lg">כדי לשמור על הפרטיות שלכם, ברגע ששניכם ראיתם את התוצאות, השמות והתשובות נמחקו לגמרי.</p>
          <a href="/" className="block text-gold underline underline-offset-4">למשחק חדש</a>
        </div>
        <QuietFeedback gameId={gameId} token={token} sent={s.feedbackSent} />
      </Shell>
    );
  if (s.locked)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <div className="animate-rise space-y-5">
          <h1 className="font-display text-3xl">התשובות במשחק הזה מוצפנות</h1>
          <p className="text-lg">כדי לשמור על הפרטיות שלכם, רק המכשיר והלינק שאיתם התחלתם לשחק יכולים לפתוח אותן.</p>
          <p className="text-muted-foreground">פתחו את המשחק מהלינק המקורי, או מהדפדפן שבו התחלתם. התשלום, אם שילמתם, כבר שמור במשחק.</p>
        </div>
      </Shell>
    );
  if (s.results && !s.paid && s.paying && !skipPayWait)
    return <PaymentWait gameId={gameId} token={token} other={s.otherName} onBack={() => setSkipPayWait(true)} />;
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
        otherPaying={s.otherPaying}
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

type GameState = Awaited<ReturnType<typeof openResults>>;
type Sealed = { answers: Answer[]; shareHealth: boolean; top: number[] };

/**
 * Opens encrypted results in the browser with the game's key (see src/lib/e2e.ts).
 * `locked`: the game is encrypted and this device has no key for it, so nothing can be shown or answered here.
 */
async function openResults(gameId: string, d: Awaited<ReturnType<typeof getGameState>>) {
  const key = keyFromAddress(gameId);
  const locked = d.encrypted && !key;
  if (!d.results || !key || (!d.results.mineE && !d.results.theirsE)) return { ...d, key, locked };
  const r = d.results;
  try {
    const mine = r.mineE ? await unseal<Sealed>(key, r.mineE) : { answers: r.mine, shareHealth: r.myShare, top: r.myTop };
    const theirs = r.theirsE ? await unseal<Sealed>(key, r.theirsE) : { answers: r.theirs, shareHealth: r.theirShare, top: r.theirTop };
    const full = readMine<Answer[]>(gameId, d.stage);
    return {
      ...d,
      key,
      locked,
      results: {
        ...r,
        mine: full && full.length === mine.answers.length ? full : mine.answers,
        theirs: theirs.answers,
        myShare: mine.shareHealth,
        theirShare: theirs.shareHealth,
        myTop: mine.top ?? [],
        theirTop: theirs.top ?? [],
      },
    };
  } catch {
    return { ...d, key, locked: true };
  }
}

/**
 * Shown to the payer after Grow, until the payment is confirmed (usually a few seconds).
 * The page checks every second and moves to the full game by itself.
 */
function PaymentWait({ gameId, token, other, onBack }: { gameId: string; token: string; other: string; onBack: () => void }) {
  const [sec, setSec] = useState(0);
  const find = useServerFn(findPaidGame);
  const openNow = useServerFn(openAfterReturn);
  const [opening, setOpening] = useState(false);
  const [openErr, setOpenErr] = useState("");
  // Back from Grow by hand (not through /paid): open the paid game now; Grow's webhook confirms it later, as on /paid.
  const openPaid = async () => {
    setOpening(true);
    setOpenErr("");
    try {
      const r = await openNow({ data: { gameId, token } });
      if (r.opened) {
        window.location.href = `/play/${gameId}?t=${token}`;
        return;
      }
    } catch {}
    setOpening(false);
    setOpenErr("לא הצלחנו לפתוח עדיין. נסו שוב בעוד רגע.");
  };
  useEffect(() => {
    const id = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  // If the payment opened another of this phone's games, go there instead of waiting here.
  useEffect(() => {
    if (sec % 3 !== 2) return;
    const games = myGames().map((g) => ({ gameId: g.id, token: g.token })).filter((g) => g.gameId !== gameId).slice(0, 40);
    if (!games.length) return;
    find({ data: { games } })
      .then((r) => {
        if (r.game) window.location.href = `/play/${r.game.id}?t=${r.game.token}`;
      })
      .catch(() => {});
  }, [sec, gameId, find]);
  const pct = Math.min(95, Math.round(100 * (1 - Math.exp(-sec / 6))));
  return (
    <Shell className="justify-center text-center">
      <Brand />
      <div className="animate-rise space-y-6">
        <div className="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-gold/20 border-t-gold" />
        <h1 className="font-display text-4xl">מאשרים את התשלום…</h1>
        <p className="text-xl">המשחק המלא שלך ושל {other} נפתח כאן עוד רגע, לבד. אין צורך לרענן.</p>
        <div className="mx-auto h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
          <div className="h-2 rounded-full bg-gold transition-all duration-1000" style={{ width: `${pct}%` }} />
        </div>
        <GoldButton onClick={openPaid} disabled={opening}>
          {opening ? "פותחים…" : "שילמתי, פתחו את המשחק"}
        </GoldButton>
        {openErr && <p className="text-sm text-destructive">{openErr}</p>}
        {sec >= 45 && (
          <p className="text-sm text-muted-foreground">
            לוקח יותר מהרגיל? ודאו שבדף התשלום כתבתם אותו מייל כמו כאן. אפשר גם ללחוץ למעלה על "צריכים עזרה?".
          </p>
        )}
        <button onClick={onBack} className="text-sm text-muted-foreground underline underline-offset-4">
          עוד לא שילמתי, חזרה
        </button>
      </div>
    </Shell>
  );
}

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
    const notify = (title: string, body: string) => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      try {
        const n = new Notification(title, { body, tag: `alexis-${gameId}` });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch {}
    };
    // After the free 5 questions both players get a phone alert (once per game) asking whether to go on to the full game.
    if (s.stage === "trial") {
      const k = `alexis:${gameId}:trial-notified`;
      let done = false;
      try {
        done = localStorage.getItem(k) === "1";
        localStorage.setItem(k, "1");
      } catch {}
      wasWaiting.current = false;
      if (!done) notify("סיימתם את 5 השאלות", `סיימת את 5 השאלות עם ${s.otherName}. רוצים להמשיך למשחק המלא?`);
      return;
    }
    if (!wasWaiting.current) return;
    wasWaiting.current = false;
    notify("הצד השני סיים לענות", "לחצו לצפייה בתוצאות");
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
  return `${window.location.origin}/play/${gameId}?t=${token}${keyHash(gameId)}`;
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
  const [agreed, setAgreed] = useState(false);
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
    // Accessibility: each new screen moves keyboard and screen-reader focus to its heading, not back to the top of the page.
    const h = document.querySelector<HTMLElement>("main h1, main h2");
    if (h && document.activeElement !== h) {
      if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
      h.classList.add("outline-none");
      h.focus({ preventScroll: true });
    }
  }, [step, pre, hydrated]);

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
          <ConsentCheck checked={agreed} onChange={setAgreed} />
          <GoldButton disabled={!agreed} onClick={() => setPre(null)}>מתחילים</GoldButton>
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
            <h2 key={q.text} tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })} className="mt-3 font-display text-3xl font-bold leading-snug outline-none">{q.text}</h2>
            {q.multi && <p className="mt-2 text-sm text-muted-foreground">ניתן לבחור יותר מתשובה אחת.</p>}
          </div>
          <div className="space-y-3">
            {q.options.map((opt, oi) => {
              const cv = answers[cur.i];
              const sel = Array.isArray(cv) ? cv.includes(oi) : cv === oi;
              return (
                <button
                  key={oi}
                  aria-pressed={sel}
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
  const needTop = (set.id === "v2" || set.id === "v3" || set.id === "v4" || set.id === "v5" || set.id === "v6") && !set.trial;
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
            // Ask for notifications right on this tap (browsers only allow the question after a tap),
            // so whoever finishes first hears when the other side is done without looking for a link.
            try {
              if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
            } catch {
              /* not supported */
            }
            setSending(true);
            setErr("");
            try {
              const share = hasPrivate && shareHealth;
              const topIds = needTop ? top : undefined;
              if (state.key && set.id !== "legacy") {
                // Encrypted here, before it leaves the phone. Private answers the player chose not to share are left out of the copy the other side can open.
                const shown = (answers as Answer[]).map((a, i) => (!share && set.questions[i]?.private ? NOT_SHARED : a));
                const enc = await seal(state.key, { answers: shown, shareHealth: share, top: topIds ?? [] });
                keepMine(gameId, state.stage, answers);
                await submit({ data: { gameId, token, answers: [], enc, shareHealth: share } });
              } else {
                await submit({ data: { gameId, token, answers: answers as Answer[], shareHealth: share, top: topIds } });
              }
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
  { id: "skip", title: "לא מתאים ביניכם", sub: "פער גדול בנושא חשוב. בדרך כלל לא מתפשרים על זה.", tone: "border-wine text-accent-foreground" },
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
  otherPaying,
  gameId,
  token,
}: {
  checkoutPending: boolean;
  otherPaying: boolean;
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
  // Full results on screen: tell the server; once both players have seen them, the game is wiped.
  const seen = useServerFn(markSeen);
  useEffect(() => {
    if (set.trial) return;
    seen({ data: { gameId, token } })
      .then((r) => {
        if (!r.wiped) return;
        // Nothing of this game is kept on this device either, apart from the "my games" line.
        try {
          for (const k of Object.keys(localStorage)) if (k.startsWith(`alexis:mine:${gameId}:`)) localStorage.removeItem(k);
        } catch {
          /* storage blocked */
        }
      })
      .catch(() => {});
  }, [gameId, token, set.trial, seen]);
  const legacy = set.id === "legacy";
  // The 38-question set ended with "do we want to meet?"; the current set has no such question.
  const end = legacy && mine.length >= 30 && theirs.length >= 30 ? ending(mine[29] as number, theirs[29] as number) : null;

  const counts = BUCKETS.map((b) => ({ ...b, n: items.filter((x) => x.bucket === b.id).length }));
  const pct = matchPct(items.map((x) => x.bucket));
  useEffect(() => {
    rememberGame({ id: gameId, token, me, other, trial: !!set.trial, pct });
  }, [gameId, token, me, other, set.trial, pct]);

  const gaps = items.filter((x) => x.bucket === "skip").length;
  const talks = items.filter((x) => x.bucket === "talk").length;
  const perfect = items.length > 0 && !gaps && !talks;
  const headline = perfect
    ? "וואו! התאמה מלאה"
    : gaps
      ? `לא מתאימים ב${gaps === 1 ? "נושא חשוב אחד" : `־${gaps} נושאים חשובים`}`
      : "מתאימים ברוב הדברים, עם נקודה לבדוק";
  const topNames = (ids: number[]) => ids.map((id) => set.questions.find((q) => q.id === id)?.topic).filter(Boolean).join(", ");

  // One page, top to bottom: the score and the bottom line, three boxes, the next step, a new partner, then small links.
  return (
    <Shell>
      <Brand />
      {!set.trial && (
        <p className="mb-4 rounded-xl bg-gold/10 p-3 text-center text-sm">
          לשמירה על הפרטיות שלכם, ברגע ששניכם תראו את התוצאות, הן יימחקו לגמרי ולא יהיה אפשר לחזור אליהן. רוצים לזכור? צלמו מסך.
        </p>
      )}
      <section className="glass animate-rise relative mb-6 overflow-hidden rounded-2xl p-6 text-center">
        {perfect && <Confetti />}
        <div className="relative">
          <h1 className="text-sm font-normal text-muted-foreground">
            {me} עם {other}
            <span className="sr-only">: {pct}% {set.trial ? "התאמה בשאלות הראשונות" : "התאמה כוללת"}</span>
          </h1>
          <div aria-hidden className="mt-2 font-display text-7xl leading-none text-gold-gradient" dir="ltr">
            {pct}%
          </div>
          <div aria-hidden className="mt-1 text-sm font-medium text-wine">{set.trial ? "התאמה בשאלות הראשונות" : "התאמה כוללת"}</div>
          <p className={cn("mt-4 font-display text-2xl", gaps ? "text-gold" : "text-sage")}>{headline}</p>
        </div>
      </section>

      <div className="space-y-3">
        {counts
          .filter((b) => b.n > 0)
          .map((b) => (
            <div key={b.id} className={cn("glass rounded-2xl border-r-4 p-4 text-right", b.tone)}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-lg font-normal text-foreground">
                  {b.title}
                  <span className="sr-only"> ({b.n} נושאים)</span>
                </h2>
                <span aria-hidden className="font-display text-2xl">{b.n}</span>
              </div>
              <ul className="mt-2 divide-y divide-border">
                {items
                  .filter((x) => x.bucket === b.id)
                  .map((x) => (
                    <li key={x.question.id} className="py-2 text-sm text-foreground">
                      {/* Topic, then each answer on its own line, so it reads clearly. */}
                      <p className="font-bold">{x.question.topic}</p>
                      {b.id === "common" ? (
                        <p>{answerText(x.question, x.a)}</p>
                      ) : (
                        <>
                          <p>את/ה: {answerText(x.question, x.a)}</p>
                          <p>{other}: {answerText(x.question, x.b)}</p>
                        </>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
      </div>

      {(myTop.length > 0 || theirTop.length > 0) && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {myTop.length > 0 && <>★ הכי חשוב לך: {topNames(myTop)}</>}
          {myTop.length > 0 && theirTop.length > 0 && <br />}
          {theirTop.length > 0 && <>★ הכי חשוב ל{other}: {topNames(theirTop)}</>}
        </p>
      )}

      {end && (
        <div className="glass my-10 rounded-2xl p-6 text-center font-display text-2xl leading-snug">
          {end === "both" && <>שניכם רוצים להיפגש.<br />עכשיו לפחות אתם מגיעים לדייט עם קצת פחות ניחושים.</>}
          {end === "clarify" && <>יש עניין – אבל יש משהו שכדאי לפתוח לפני שקובעים.</>}
          {end === "no" && <>לא כל התאמה צריכה להפוך לדייט.<br />לפעמים לגלות את זה לפני הפגישה זו בדיוק התוצאה הטובה.</>}
        </div>
      )}

      {set.trial && (
        <UpgradeCard
          gameId={gameId}
          token={token}
          other={other}
          pending={checkoutPending}
          otherPaying={otherPaying}
          question={gaps ? "למרות הפער, רוצים בכל זאת להמשיך למשחק המלא?" : "ממשיכים למשחק המלא?"}
        />
      )}

      <a
        href={`/?new=1&me=${encodeURIComponent(me)}&from=${encodeURIComponent(gameId)}&ft=${encodeURIComponent(token)}`}
        className="glass mt-8 block rounded-2xl border-2 border-wine p-5 text-center font-display text-xl text-wine shadow-[0_5px_0_var(--wine)]"
      >
        שליחה לפרטנר חדש
      </a>

      <div className="space-y-4 pb-10 pt-8">
        <MyGames me={me} />
        <QuietFeedback gameId={gameId} token={token} sent={feedbackSent} />
      </div>
      <LegalLinks />
    </Shell>
  );
}

/** AI summary just for this player: match points and follow-up questions, from shared answers only. */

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

/** The rating stays a small link at the very end; the card opens only for whoever wants to rate. */

function QuietFeedback({ gameId, token, sent }: { gameId: string; token: string; sent: boolean }) {
  const [open, setOpen] = useState(false);
  if (sent) return null;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mx-auto mt-8 block text-sm text-muted-foreground underline underline-offset-4">
        רוצים לדרג את המשחק?
      </button>
    );
  return <FeedbackCard gameId={gameId} token={token} sent={sent} />;
}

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
        placeholder="מה אהבת? מה כדאי לשפר? (לא חובה, ובלי שמות או פרטים מזהים)"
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
function UpgradeCard({ gameId, token, other, pending, otherPaying, question }: { gameId: string; token: string; other: string; pending: boolean; otherPaying: boolean; question?: string }) {
  // One payment opens the game for both: while the other player is paying, this one is not asked to pay.
  const [payAnyway, setPayAnyway] = useState(false);
  const checkout = useServerFn(startCheckout);
  const redeem = useServerFn(redeemCode);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [news, setNews] = useState(false);

  const pay = async () => {
    if (!agreed) {
      setErr("כדי להמשיך לתשלום צריך לסמן שקראת ואת/ה מסכים/ה לתנאי השימוש.");
      return;
    }
    const cleaned = cleanEmail(email);
    if (!looksLikeEmail(cleaned)) {
      setErr("כתבו כתובת מייל תקינה. צריך להשתמש באותו מייל גם בדף התשלום.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await checkout({ data: { gameId, token, email: cleaned, marketing: news } });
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

  if (PILOT)
    return (
      <section className="glass animate-rise mt-10 space-y-4 rounded-2xl border border-gold/40 p-6 text-center">
        <h2 className="font-display text-3xl">{question ?? `לשלוח ל${other} את המשחק המלא?`}</h2>
        <p className="text-muted-foreground">
          השאלות המעמיקות: זוגיות, כסף, ילדים, אורח חיים ועוד. הכניסו את קוד הפיילוט כדי לפתוח את המשחק המלא לך ול{other}, באותו לינק ששלחת.
        </p>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            maxLength={20}
            placeholder="קוד פיילוט"
            aria-label="קוד פיילוט"
            className="glass min-w-0 flex-1 rounded-xl px-4 py-3 text-center tracking-widest text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <GhostButton disabled={busy || !code.trim()} onClick={useCode} className="w-auto px-5">
            אישור
          </GhostButton>
        </div>
        {err && <p className="text-sm text-destructive">{err}</p>}
      </section>
    );

  if (otherPaying && !payAnyway)
    return (
      <section className="glass animate-rise mt-10 space-y-4 rounded-2xl border border-gold/40 p-6 text-center">
        <h2 className="font-display text-2xl">{other} כבר משלם/ת על המשחק המלא</h2>
        <p className="text-muted-foreground">אין צורך שתשלמו גם אתם. המשחק המלא ייפתח כאן לבד ברגע שהתשלום יאושר.</p>
        <div className="mx-auto h-2 w-2 rounded-full bg-gold animate-breathe" />
        <button type="button" onClick={() => setPayAnyway(true)} className="text-xs text-muted-foreground underline underline-offset-4">
          {other} לא סיים/ה לשלם? לתשלום בעצמי
        </button>
      </section>
    );

  return (
    <section className="glass animate-rise mt-10 space-y-4 rounded-2xl border border-gold/40 p-6 text-center">
      <h2 className="font-display text-3xl">{question ?? `לשלוח ל${other} את המשחק המלא?`}</h2>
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
      <label className="flex items-start gap-3 text-right text-sm">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => {
            setAgreed(e.target.checked);
            if (e.target.checked) setErr("");
          }}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gold)]"
        />
        <span>
          קראתי ואני מסכים/ה ל
          <a href="/terms" target="_blank" rel="noopener" className="text-gold underline underline-offset-4">תנאי השימוש</a>
          {" "}ול
          <a href="/privacy" target="_blank" rel="noopener" className="text-gold underline underline-offset-4">מדיניות הפרטיות</a>
          , כולל מדיניות הביטול: המשחק נפתח מיד, ולכן אין החזר כספי, חוץ ממקרה של תקלה אצלנו.
        </span>
      </label>
      <label className="flex items-start gap-3 text-right text-sm">
        <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gold)]" />
        <span>אשמח לקבל במייל עדכונים ומבצעים מאלקסיס (לא חובה, ואפשר להסיר בכל עת).</span>
      </label>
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
