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
/** Shown under every "start" button: pressing it is the player's consent to the terms and privacy policy. */
export function ConsentNote() {
  return (
    <p className="text-center text-xs text-muted-foreground">
      בלחיצה על "מתחילים" אני מאשר/ת שאני בן/בת 18 ומעלה, שקראתי ואני מסכים/ה ל
      <Link to="/terms" target="_blank" className="underline">תנאי השימוש</Link>
      {" "}ול
      <Link to="/privacy" target="_blank" className="underline">מדיניות הפרטיות</Link>
      , שאני מסכים/ה שהתשובות שלי, כולל תשובות בנושאים אישיים, יישמרו כמתואר בה, ושהשימוש במשחק ומסירת המידע הם מרצוני ועל אחריותי.
    </p>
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
