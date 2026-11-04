import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Brand, GoldButton, Shell } from "@/components/alexis";
import { createGame } from "@/lib/game.functions";
import { GROW_PAYMENT_LINK, PRICE_ILS } from "@/lib/grow";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "לפני הדייט – בואו נדבר תכל׳ס" },
      { name: "description", content: "25 שאלות שיעזרו לנו לגלות אם אנחנו מתאימים, עוד לפני שנפגשים." },
      { property: "og:title", content: "לפני הדייט – בואו נדבר תכל׳ס" },
      { property: "og:description", content: "25 שאלות שיעזרו לנו לגלות אם אנחנו מתאימים." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [step, setStep] = useState<"home" | "names">("home");
  const [nameA, setNameA] = useState("");
  const [nameB, setNameB] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const create = useServerFn(createGame);
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");

  async function start() {
    const cleanPhone = phone.replace(/[^\d]/g, "");
    if (fullName.trim().split(/\s+/).length < 2) return setErr("כתבו שם פרטי ושם משפחה");
    if (!/^0\d{8,9}$/.test(cleanPhone)) return setErr("מספר הטלפון לא נכון");
    setBusy(true);
    setErr("");
    const free = code.trim() === "1234";
    // Open Grow inside the click so phones don't block it.
    const growTab = free ? null : window.open(GROW_PAYMENT_LINK, "_blank");
    try {
      const g = await create({ data: { nameA, nameB, fullName: fullName.trim(), phone: cleanPhone, code: code.trim() } });
      if (!free && !growTab) window.open(GROW_PAYMENT_LINK, "_blank");
      navigate({ to: "/play/$gameId", params: { gameId: g.id }, search: { t: g.tokenA } });
    } catch {
      growTab?.close();
      setErr("משהו השתבש, נסו שוב");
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
          <p className="font-display text-xl">25 שאלות שיעזרו לנו לגלות אם אנחנו מתאימים.</p>
          <p className="text-lg leading-relaxed text-muted-foreground">
            עוד לא נפגשתם? מצוין.
            <br />
            לפני שאתם משקיעים ערב שלם בדייט, בואו נגלה אם אתם בכלל מחפשים את אותו הדבר.
          </p>
          <div className="grid grid-cols-3 gap-2 font-display">
            {[["25", "שאלות"], ["5", "פרקים"], ["2", "אנשים"]].map(([n, l]) => (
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
      <form
        className="animate-rise space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (nameA.trim() && nameB.trim()) start();
        }}
      >
        <Field label="מה השם שלך?" value={nameA} onChange={setNameA} />
        <Field label="מה השם של האדם שאיתו את/ה משחק/ת?" value={nameB} onChange={setNameB} />
        <Field label="שם מלא לתשלום" value={fullName} onChange={setFullName} />
        <Field label="טלפון" value={phone} onChange={setPhone} />
        <Field label="קוד (לא חובה)" value={code} onChange={setCode} />
        {err && <p className="text-sm text-destructive">{err}</p>}
        <GoldButton type="submit" disabled={busy || !nameA.trim() || !nameB.trim()}>
          {busy ? "פותחים תשלום…" : `לתשלום ${PRICE_ILS} ש״ח`}
        </GoldButton>
        <p className="text-center text-xs text-muted-foreground">
          התשלום מאובטח דרך Grow. בדף התשלום כתבו את אותו מספר טלפון.
        </p>
      </form>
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
