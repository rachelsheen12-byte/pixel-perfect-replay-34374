import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Brand, GoldButton, Shell } from "@/components/alexis";
import { createGame } from "@/lib/game.functions";
import { QUESTIONS, ROUNDS } from "@/lib/questions";
import { GROW_PAYMENT_LINK, PRICE_ILS } from "@/lib/grow";
import { savePendingGame } from "@/lib/pending-game";


export const Route = createFileRoute("/")({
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
  const [step, setStep] = useState<"home" | "names">("home");
  const [nameA, setNameA] = useState("");
  const [nameB, setNameB] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"" | "free" | "paid">("");
  const [err, setErr] = useState("");
  const create = useServerFn(createGame);
  const navigate = useNavigate();
  const namesOk = !!nameA.trim() && !!nameB.trim();

  async function start(mode: "free" | "paid") {
    if (!namesOk) {
      setErr("כתבו קודם את שני השמות");
      return;
    }
    if (mode === "free" && !code.trim()) {
      setErr("הקלידו את קוד הכניסה");
      return;
    }
    if (mode === "paid" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErr("כתבו כתובת מייל תקינה. צריך להשתמש באותו מייל גם בדף התשלום.");
      return;
    }
    setBusy(mode);
    setErr("");
    try {
      const g = await create({ data: { nameA, nameB, mode, code: mode === "free" ? code : undefined, email: mode === "paid" ? email.trim() : undefined } });
      if (g.error) {
        setErr(g.error);
        setBusy("");
        return;
      }
      if (mode === "paid") {
        // Grow returns the buyer to /paid, which sends them back into this game.
        savePendingGame(g.id, g.tokenA);
        window.location.href = GROW_PAYMENT_LINK;
        return;
      }
      navigate({ to: "/play/$gameId", params: { gameId: g.id }, search: { t: g.tokenA } });
    } catch (e) {
      console.error("[createGame]", e);
      const detail = e instanceof Error && e.message ? ` (${e.message})` : "";
      setErr(`משהו השתבש, נסו שוב${detail}`);
      setBusy("");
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
        </div>
      </Shell>
    );

  return (
    <Shell className="justify-center">
      <Brand />
      <div className="animate-rise space-y-6">
        <Field label="מה השם שלך?" value={nameA} onChange={setNameA} />
        <Field label="מה השם של האדם שאיתו את/ה משחק/ת?" value={nameB} onChange={setNameB} />

        <form
          className="glass space-y-4 rounded-2xl p-5"
          onSubmit={(e) => {
            e.preventDefault();
            start("free");
          }}
        >
          <h2 className="font-display text-2xl">כניסה חינם עם קוד</h2>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            placeholder="קוד כניסה"
            aria-label="קוד כניסה"
            className="glass w-full rounded-xl px-4 py-4 text-center text-lg tracking-widest text-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          <GoldButton type="submit" disabled={!!busy}>
            {busy === "free" ? "פותחים…" : "כניסה עם קוד"}
          </GoldButton>
        </form>

        <div className="glass space-y-4 rounded-2xl p-5">
          <h2 className="font-display text-2xl">כניסה בתשלום</h2>
          <p className="text-muted-foreground">
            {PRICE_ILS} ש״ח בתשלום מאובטח בגרואו. כתבו את המייל שלכם, והשתמשו <strong>באותו מייל</strong> בדף התשלום. אחרי התשלום תחזרו ישר למשחק.
          </p>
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
          <GoldButton type="button" disabled={!!busy} onClick={() => start("paid")}>
            {busy === "paid" ? "עוברים לתשלום…" : `לתשלום ${PRICE_ILS} ש״ח`}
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
