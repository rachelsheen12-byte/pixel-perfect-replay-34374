import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Brand, Shell } from "@/components/alexis";
import { OWNER } from "@/lib/legal";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Shell>
      <Brand />
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">עודכן לאחרונה: {OWNER.updated}</p>
      <div className="mt-6 space-y-5 leading-relaxed [&_h2]:font-display [&_h2]:text-xl [&_h2]:mt-2 [&_ul]:list-disc [&_ul]:pr-5 [&_ul]:space-y-1">
        {children}
      </div>
      <Link to="/" className="mt-10 block text-center text-sm text-wine underline">חזרה למשחק</Link>
    </Shell>
  );
}

export function Contact() {
  if (!OWNER.email) return <p>פרטי הפנייה לשירות הלקוחות יתעדכנו כאן בקרוב.</p>;
  return (
    <p>
      {OWNER.name && <>{OWNER.name} · </>}<a className="underline" dir="ltr" href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
    </p>
  );
}

/** Small links at the bottom of the main pages. */
/**
 * A required, unticked checkbox above every "start" button: no one plays without actively agreeing to the terms,
 * the privacy policy, being 18+, and playing entirely at their own risk. Why: the owner asked for the strongest
 * possible consent during the free pilot.
 */
export function ConsentCheck({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 text-right text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gold)]"
      />
      <span>
        אני בן/בת 18 ומעלה, קראתי ואני מסכים/ה ל
        <Link to="/terms" target="_blank" className="text-gold underline underline-offset-4">תנאי השימוש</Link>
        {" "}ול
        <Link to="/privacy" target="_blank" className="text-gold underline underline-offset-4">מדיניות הפרטיות</Link>
        . אני משתתף/ת מרצוני, ומבין/ה שהשימוש במשחק ומסירת המידע הם <strong>על אחריותי המלאה והבלעדית</strong>, כולל הסיכון לדליפת מידע.
      </span>
    </label>
  );
}

export function LegalLinks() {
  return (
    <p className="mt-10 text-center text-xs text-muted-foreground">
      <Link to="/privacy" className="underline">מדיניות פרטיות</Link>
      {" · "}
      <Link to="/terms" className="underline">תנאי שימוש</Link>
      {" · "}
      <Link to="/accessibility" className="underline">הצהרת נגישות</Link>
    </p>
  );
}
