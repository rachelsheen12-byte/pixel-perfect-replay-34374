import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Brand, GoldButton, Shell } from "@/components/alexis";
import { getAdminStats } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "דף מנהל · לפני הדייט" }, { name: "robots", content: "noindex" }] }),
  component: Admin,
});

type Stats = Exclude<Awaited<ReturnType<typeof getAdminStats>>, { error: unknown }>;
const KEY = "alexis:admin";
const fmtDate = (s: string) => new Date(s).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

function Admin() {
  const load = useServerFn(getAdminStats);
  const [pw, setPw] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(password: string) {
    setBusy(true);
    setMsg("");
    try {
      const r = await load({ data: { password } });
      if ("error" in r) {
        if (r.error === "missing") setMsg("עוד לא נקבעה סיסמה. צריך להוסיף ADMIN_PASSWORD בורסל.");
        else if (r.error === "wrong") setMsg("הסיסמה לא נכונה");
        else setMsg("לא הצלחנו לקרוא את הנתונים. נסו שוב.");
        try { localStorage.removeItem(KEY); } catch {}
        return;
      }
      try { localStorage.setItem(KEY, password); } catch {}
      setStats(r);
    } catch {
      setMsg("לא הצלחנו לקרוא את הנתונים. נסו שוב.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let saved = "";
    try { saved = localStorage.getItem(KEY) || ""; } catch {}
    if (saved) void open(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!stats)
    return (
      <Shell className="justify-center text-center">
        <Brand />
        <h1 className="font-display text-3xl">דף מנהל</h1>
        <form className="mx-auto w-full max-w-xs space-y-3" onSubmit={(e) => { e.preventDefault(); void open(pw); }}>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="סיסמה"
            className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-center text-base" />
          <GoldButton type="submit" disabled={busy || !pw} className="w-full">{busy ? "בודקים…" : "כניסה"}</GoldButton>
          {msg && <p className="text-sm text-gold">{msg}</p>}
        </form>
      </Shell>
    );

  const t = stats.totals;
  const maxDay = Math.max(1, ...stats.days.map((d) => d.games));
  const maxStar = Math.max(1, ...t.starCounts);
  const tiles: [string, string | number][] = [
    ["משחקים שנפתחו", t.games],
    ["שחקנים", t.players],
    ["סיימו ניסיון (שניהם)", t.trialsDone],
    ["שילמו", t.paidGrow],
    ["סיימו משחק מלא", t.fullDone],
    ["הכנסות משוערות", `${(t.paidGrow * stats.price).toLocaleString("he-IL")} ₪`],
  ];

  return (
    <Shell>
      <Brand />
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl">דף מנהל</h1>
        <button onClick={() => void open(localStorage.getItem(KEY) || pw)} className="text-sm text-wine underline">רענון</button>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, v]) => (
          <div key={label} className="glass rounded-2xl p-4 text-center">
            <p className="font-display text-3xl tabular-nums">{typeof v === "number" ? v.toLocaleString("he-IL") : v}</p>
            <p className="mt-1 text-sm text-muted-foreground">{label}</p>
          </div>
        ))}
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">משחקים חדשים ב־14 הימים האחרונים</h2>
        <div className="mt-4 flex h-32 items-end gap-1" dir="ltr">
          {stats.days.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[11px] tabular-nums">{d.games || ""}</span>
              <div className="w-full rounded-t bg-wine" style={{ height: `${(d.games / maxDay) * 90}%`, minHeight: d.games ? 4 : 1 }} />
              <span className="text-[10px] text-muted-foreground">{fmtDate(d.day)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">דירוג</h2>
        {t.ratings ? (
          <>
            <p className="mt-2"><span className="font-display text-3xl">{t.avgStars.toFixed(1)}</span> מתוך 5 · {t.ratings} דירוגים</p>
            <div className="mt-3 space-y-1">
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} className="flex items-center gap-2 text-sm">
                  <span className="w-16 shrink-0 text-gold">{stars(n)}</span>
                  <div className="h-3 flex-1 rounded bg-muted"><div className="h-3 rounded bg-gold" style={{ width: `${(t.starCounts[n - 1]! / maxStar) * 100}%` }} /></div>
                  <span className="w-6 text-left tabular-nums">{t.starCounts[n - 1]}</span>
                </div>
              ))}
            </div>
          </>
        ) : <p className="mt-2 text-muted-foreground">עוד אין דירוגים</p>}
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">חוות דעת</h2>
        {stats.feedback.length ? (
          <ul className="mt-3 divide-y divide-border">
            {stats.feedback.map((f, i) => (
              <li key={i} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold">{f.name} <span className="font-normal text-muted-foreground">(שיחק/ה עם {f.other})</span></span>
                  <span className="whitespace-nowrap"><span className="text-gold">{stars(f.stars)}</span> · {fmtDate(f.at)}</span>
                </div>
                {f.text && <p className="mt-1 whitespace-pre-wrap">{f.text}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted-foreground">עוד אין חוות דעת</p>}
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">משחקים אחרונים</h2>
        <ul className="mt-3 divide-y divide-border text-sm">
          {stats.recent.map((g, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2">
              <span>{g.a} ו{g.b}</span>
              <span className="whitespace-nowrap text-muted-foreground">{g.status} · {fmtDate(g.at)}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-6 text-center text-xs text-muted-foreground">משחקי בדיקה לא נספרים. "שילמו" = תשלומים שעברו דרך Grow.</p>
    </Shell>
  );
}
