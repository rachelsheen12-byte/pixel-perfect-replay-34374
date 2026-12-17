import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { Brand, GoldButton, Shell } from "@/components/alexis";
import { createGame, createTestGame } from "@/lib/game.functions";
import { FREE_COUNT, QUESTIONS, ROUNDS } from "@/lib/questions";
import { PRICE_ILS } from "@/lib/grow";
import { PILOT } from "@/lib/pilot";
import { MyGames } from "@/components/my-games";
import { ConsentCheck, LegalLinks } from "@/components/legal-page";
import { keyFor, newKey, saveKey } from "@/lib/e2e";


export const Route = createFileRoute("/")({
  // /?test=1 shows the owner's test shortcut (needs the access code).
  validateSearch: z.object({
    test: z.union([z.string(), z.number()]).optional(),
    new: z.union([z.string(), z.number()]).optional(),
    me: z.string().max(40).optional(),
    /** The game "שליחה לפרטנר חדש" was pressed in, and that player's link token: their answers carry over. */
    from: z.string().max(40).optional(),
    ft: z.string().max(60).optional(),
  }),
  head: () => ({
    meta: [
      { title: "לפני הדייט – בואו נדבר תכל׳ס" },
      { name: "description", content: `${QUESTIONS.length} שאלות שיעזרו לנו לגלות אם אנחנו מתאימים, עוד לפני שנפגשים.` },
      { property: "og:title", content: "לפני הדייט – בואו נדבר תכל׳ס" },
      { property: "og:description", content: `${QUESTIONS.length} שאלות שיעזרו לנו לגלות אם אנחנו מתאימים.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "לפני הדייט – בואו נדבר תכל׳ס" },
      { name: "twitter:description", content: `${QUESTIONS.length} שאלות שיעזרו לנו לגלות אם אנחנו מתאימים.` },
    ],
  }),
  component: Index,
});

function Index() {
  const { test, new: fresh, me, from, ft } = Route.useSearch();
  // /?new=1 (from "שליחה לפרטנר חדש") goes straight to the names screen.
  return test ? <TestShortcut /> : <Home startAtNames={!!fresh} me={me} from={from && ft ? { gameId: from, token: ft } : undefined} />;
}

function Home({ startAtNames = false, me, from }: { startAtNames?: boolean; me?: string | undefined; from?: { gameId: string; token: string } | undefined }) {
  const [step, setStep] = useState<"home" | "names">(startAtNames ? "names" : "home");
  const [nameA, setNameA] = useState("");
  // A returning player's name is remembered on this device, so only the other person's name is asked.
  const [editName, setEditName] = useState(true);
  useEffect(() => {
    try {
      // "שליחה לפרטנר חדש" passes the name of whoever pressed it: that player starts the new game.
      const saved = me?.trim() || localStorage.getItem("alexis:myname");
      if (saved) {
        setNameA(saved);
        // From "שליחה לפרטנר חדש" the name stays in an open field, so whoever plays can see it and change it.
        setEditName(!!me);
      }
    } catch {}
  }, [me]);
  const [nameB, setNameB] = useState("");
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [err, setErr] = useState("");
  const create = useServerFn(createGame);
  const navigate = useNavigate();

  async function start() {
    if (!nameA.trim() || !nameB.trim()) {
      setErr("כתבו קודם את שני השמות");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      let owner = "";
      try { owner = localStorage.getItem("alexis:admin") || ""; } catch {}
      const g = await create({ data: { nameA, nameB, ...(from ? { from } : {}), ...(owner ? { owner } : {}) } });
      // The game's encryption key. A game sent on to a new partner keeps the first game's key, so the carried answers still open.
      saveKey(g.id, (from && keyFor(from.gameId)) || newKey());
      // The device's own name is kept only from its own start screen, not from a game started for someone else.
      if (!me)
        try {
          localStorage.setItem("alexis:myname", nameA.trim().slice(0, 40));
        } catch {}
      navigate({ to: "/play/$gameId", params: { gameId: g.id }, search: { t: g.tokenA } });
    } catch (e) {
      console.error("[createGame]", e);
      const detail = e instanceof Error && e.message ? ` (${e.message})` : "";
      setErr(`משהו השתבש, נסו שוב${detail}`);
      setBusy(false);
    }
  }

  if (step === "home")
    return (
      <Shell className="justify-center text-center">
        <div className="animate-rise space-y-8">
          <Brand />
          <h1 className="font-display text-5xl font-black leading-tight">
            <span className="text-gold-gradient">לפני הדייט</span>
            <br />
            בואו נדבר תכל׳ס
          </h1>
          <p className="font-display text-xl">{QUESTIONS.length} שאלות שיעזרו לנו לגלות אם אנחנו מתאימים.</p>
          <p className="text-lg leading-relaxed text-muted-foreground">
            עוד לא נפגשתם? מצוין.
            <br />
            לפני שאתם משקיעים ערב שלם בדייט, בואו נגלה אם אתם בכלל מחפשים את אותו הדבר.
          </p>
          <div className="grid grid-cols-3 gap-2 font-display">
            {[[String(QUESTIONS.length), "שאלות"], [String(ROUNDS.length), "פרקים"], ["2", "אנשים"]].map(([n, l]) => (
              <div key={l} className="glass rounded-xl py-4">
                <div className="text-3xl text-gold">{n}</div>
                <div className="text-sm text-muted-foreground">{l}</div>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">ותוצאה אחת שתיתן לכם קצת יותר מידע לפני שאתם קובעים.</p>
          <GoldButton onClick={() => setStep("names")}>בואו נגלה אם שווה להיפגש</GoldButton>
          <MyGames me={nameA.trim() || undefined} />
        </div>
        <LegalLinks />
      </Shell>
    );

  return (
    <Shell className="justify-center">
      <Brand />
      <div className="animate-rise space-y-6">
        {editName || !nameA.trim() ? (
          <Field label="מה השם שלך?" value={nameA} onChange={setNameA} />
        ) : (
          <p className="text-center text-muted-foreground">
            משחקים בתור <b className="text-foreground">{nameA}</b> ·{" "}
            <button type="button" onClick={() => setEditName(true)} className="text-gold underline underline-offset-4">
              שינוי שם
            </button>
          </p>
        )}
        <Field label="מה השם של האדם שאיתו את/ה משחק/ת?" value={nameB} onChange={setNameB} />

        <div className="glass space-y-3 rounded-2xl p-5 text-center">
          <p className="text-muted-foreground">
            {PILOT
              ? <>{QUESTIONS.length} שאלות לכל אחד מכם, ובסוף בדיקת התאמה לשניכם. בתקופת הפיילוט המשחק כולו בחינם.</>
              : <>מתחילים בחינם: {FREE_COUNT} שאלות ראשונות לשניכם, בדיקת התאמה וסיכום. אם יש עניין, ממשיכים לשאלות המעמיקות ב־{PRICE_ILS} ש״ח.</>}
          </p>
          <ConsentCheck checked={agreed} onChange={setAgreed} />
          <GoldButton onClick={start} disabled={busy || !agreed}>
            {busy ? "פותחים…" : PILOT ? "מתחילים" : "מתחילים בחינם"}
          </GoldButton>
        </div>

        {err && <p className="text-center text-sm text-destructive">{err}</p>}
      </div>
    </Shell>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-3">
      <span className="font-display text-2xl">{label}</span>
      <input
        value={value}
        maxLength={40}
        onChange={(e) => onChange(e.target.value)}
        className="glass w-full rounded-xl px-4 py-4 text-lg text-foreground outline-none focus:ring-2 focus:ring-ring"
      />
    </label>
  );
}

/** Owner's shortcut: one click to a game where both sides finished the free questions, ready for a test payment. */
function TestShortcut() {
  const make = useServerFn(createTestGame);
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (full: boolean) => {
    setBusy(true);
    setErr("");
    try {
      const r = await make({ data: { code, full } });
      if (r.error) {
        setErr(r.error);
        setBusy(false);
        return;
      }
      navigate({ to: "/play/$gameId", params: { gameId: r.id }, search: { t: r.tokenA } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "משהו השתבש");
      setBusy(false);
    }
  };
  return (
    <Shell className="justify-center text-center">
      <Brand />
      <div className="animate-rise space-y-5">
        <h1 className="font-display text-3xl">בדיקה מהירה</h1>
        <p className="text-muted-foreground">משחק חדש ששני הצדדים כבר ענו בו, עם תשובות אקראיות. מגיעים ישר לתוצאות.</p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          maxLength={20}
          placeholder="קוד כניסה"
          aria-label="קוד כניסה"
          className="glass w-full rounded-xl px-4 py-4 text-center text-lg tracking-widest text-foreground outline-none focus:ring-2 focus:ring-ring"
        />
        <GoldButton disabled={busy || !code.trim()} onClick={() => go(false)}>
          {busy ? "יוצרים…" : "בדיקת 5 שאלות הניסיון"}
        </GoldButton>
        <GoldButton disabled={busy || !code.trim()} onClick={() => go(true)}>
          {busy ? "יוצרים…" : "בדיקת המשחק המלא והסיכום"}
        </GoldButton>
        {err && <p className="text-sm text-destructive">{err}</p>}
      </div>
    </Shell>
  );
}

