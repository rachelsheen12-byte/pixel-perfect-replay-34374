import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Brand, GoldButton, Shell } from "@/components/alexis";
import { getAdminStats, removeFromMailing, setTicketStatus } from "@/lib/admin.functions";
import { myGames } from "@/lib/history";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "דף מנהל · לפני הדייט" }, { name: "robots", content: "noindex" }] }),
  component: Admin,
});

type Stats = Exclude<Awaited<ReturnType<typeof getAdminStats>>, { error: unknown }>;
const KEY = "alexis:admin";
const SEEN = "alexis:admin-seen";
/** The owner's own tests: games played on this device, plus games she marks by hand ("+id"), minus ones she unmarks ("-id"). */
const TESTS = "alexis:admin-tests";
function readMarks(): string[] {
  try { return JSON.parse(localStorage.getItem(TESTS) || "[]"); } catch { return []; }
}
function testIds(): string[] {
  const marks = readMarks();
  const ids = new Set<string>();
  try { myGames().forEach((g) => ids.add(g.id)); } catch {}
  for (const m of marks) {
    if (m.startsWith("+")) ids.add(m.slice(1));
    if (m.startsWith("-")) ids.delete(m.slice(1));
  }
  return [...ids].slice(0, 1000);
}
function setMark(id: string, test: boolean) {
  const marks = readMarks().filter((m) => m.slice(1) !== id);
  marks.push((test ? "+" : "-") + id);
  try { localStorage.setItem(TESTS, JSON.stringify(marks.slice(-1000))); } catch {}
}
const fmtTime = (s: string) => new Date(s).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtDate = (s: string) => new Date(s).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

function savedPw() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

function Admin() {
  const load = useServerFn(getAdminStats);
  const setStatus = useServerFn(setTicketStatus);
  const unsubscribe = useServerFn(removeFromMailing);
  const [copiedList, setCopiedList] = useState(false);
  const [pw, setPw] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(password: string) {
    setBusy(true);
    setMsg("");
    try {
      const untests = readMarks().filter((m) => m.startsWith("-")).map((m) => m.slice(1)).slice(-1000);
      const r = await load({ data: { password, tests: testIds(), untests } });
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

  // While this page is open (also in a background tab), check every minute and alert on new payments and problems.
  const seen = useRef<Set<string> | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  useEffect(() => {
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
  }, []);
  useEffect(() => {
    if (!stats) return;
    const keys = [...stats.payments.map((p) => `pay:${p.tx}`), ...stats.problems.map((p) => `prob:${p.key}`)];
    let stored: string[] = [];
    try { stored = JSON.parse(localStorage.getItem(SEEN) || "[]"); } catch {}
    if (!seen.current) {
      seen.current = new Set(stored);
      // The very first visit only remembers what is already there, so old items do not all ring at once.
      if (!stored.length) keys.forEach((k) => seen.current!.add(k));
    }
    const fresh = keys.filter((k) => !seen.current!.has(k));
    for (const k of fresh) {
      seen.current.add(k);
      const pay = stats.payments.find((p) => `pay:${p.tx}` === k);
      const prob = stats.problems.find((p) => `prob:${p.key}` === k);
      const title = pay ? `התקבל תשלום: ${pay.amount} ש״ח` : `צריך לבדוק: ${prob?.title ?? ""}`;
      const body = pay ? `${pay.a} עם ${pay.b}` : prob?.detail ?? "";
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try { new Notification(title, { body, tag: k }); } catch {}
      }
    }
    try { localStorage.setItem(SEEN, JSON.stringify([...seen.current].slice(-2000))); } catch {}
  }, [stats]);
  useEffect(() => {
    if (!stats) return;
    const id = setInterval(() => {
      let saved = "";
      try { saved = localStorage.getItem(KEY) || ""; } catch {}
      if (saved) void open(saved);
    }, 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!stats]);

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
    ["נכנסו עם קוד", t.codes],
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

      {perm === "default" && (
        <button onClick={async () => setPerm(await Notification.requestPermission())}
          className="mt-4 w-full rounded-xl border-2 border-wine p-3 text-wine">
          הפעלת התראות על כל תשלום ובעיה
        </button>
      )}
      {perm === "granted" && <p className="mt-3 text-sm text-muted-foreground">התראות פעילות כשהדף הזה פתוח (גם ברקע). הדף בודק כל דקה.</p>}

      <section className={`glass mt-6 rounded-2xl p-5 ${stats.problems.length ? "border-gold" : ""}`}>
        <h2 className="font-display text-xl">צריך לבדוק {stats.problems.length ? `(${stats.problems.length})` : ""}</h2>
        {stats.problems.length ? (
          <ul className="mt-3 divide-y divide-border">
            {stats.problems.map((p) => (
              <li key={p.key} className="py-3">
                <div className="flex flex-wrap justify-between gap-2"><span className="font-bold">{p.title}</span><span className="text-sm text-muted-foreground whitespace-nowrap">{fmtTime(p.at)}</span></div>
                <p className="mt-1 text-sm">{p.detail}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted-foreground">אין בעיות פתוחות</p>}
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">פניות לשירות לקוחות ({stats.tickets.filter((t) => t.status === "open").length} פתוחות)</h2>
        {!stats.ticketsReady ? (
          <p className="mt-2 text-sm text-gold">כדי לקבל פניות מהבוט צריך להריץ פעם אחת את קובץ ההגדרה ב־Supabase.</p>
        ) : stats.tickets.length ? (
          <ul className="mt-3 divide-y divide-border">
            {stats.tickets.map((t) => (
              <li key={t.id} className={`py-3 ${t.status === "done" ? "opacity-50" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{t.name} · <span dir="ltr" className="font-normal">{t.contact}</span></span>
                  <span className="whitespace-nowrap text-sm text-muted-foreground">{fmtTime(t.created_at)}</span>
                </div>
                <details className="mt-1 text-sm">
                  <summary className="cursor-pointer text-wine">השיחה עם הבוט</summary>
                  <div className="mt-2 space-y-1">
                    {t.messages.map((m, i) => (
                      <p key={i}><strong>{m.role === "user" ? t.name : "בוט"}:</strong> {m.content}</p>
                    ))}
                    {t.game_id && <p className="text-muted-foreground">משחק: {t.game_id}</p>}
                  </div>
                </details>
                <button className="mt-2 rounded-full border border-border px-3 py-1 text-sm"
                  onClick={async () => {
                    let pwd = "";
                    try { pwd = localStorage.getItem(KEY) || ""; } catch {}
                    await setStatus({ data: { password: pwd, id: t.id, status: t.status === "open" ? "done" : "open" } });
                    void open(pwd);
                  }}>
                  {t.status === "open" ? "סימון כטופל" : "פתיחה מחדש"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted-foreground">אין פניות</p>}
      </section>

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
        <h2 className="font-display text-xl">דוח תשלומים</h2>
        {stats.payments.length ? (
          <>
            <p className="mt-2">{stats.payments.length} תשלומים · סה״כ <strong>{(stats.payments.length * stats.price).toLocaleString("he-IL")} ש״ח</strong></p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-right text-muted-foreground"><th className="py-1">מתי</th><th>מי</th><th>מייל</th><th>סכום</th></tr></thead>
                <tbody>
                  {stats.payments.map((p) => (
                    <tr key={p.tx} className="border-t border-border">
                      <td className="py-2 whitespace-nowrap">{fmtTime(p.at)}</td>
                      <td>{p.a} עם {p.b}</td>
                      <td dir="ltr" className="text-right break-all">{p.email || ""}</td>
                      <td className="whitespace-nowrap">{p.amount} ש״ח</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : <p className="mt-2 text-muted-foreground">עוד אין תשלומים</p>}
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">כל המשתתפים ({stats.players.length})</h2>
        <ul className="mt-3 max-h-96 divide-y divide-border overflow-y-auto text-sm">
          {stats.players.map((p, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2">
              <span><strong>{p.name}</strong> <span className="text-muted-foreground">עם {p.other}</span></span>
              <span className="whitespace-nowrap text-muted-foreground">{p.stage} · <Entry e={p.entry} /> · {fmtDate(p.at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">משחקים אחרונים</h2>
        <ul className="mt-3 divide-y divide-border text-sm">
          {stats.recent.map((g, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{g.a} עם {g.b}</span>
              <span className="whitespace-nowrap text-muted-foreground">{g.status} · <Entry e={g.entry} /> · {fmtDate(g.at)}</span>
              <button className="rounded-full border border-border px-2 py-0.5 text-xs" onClick={() => { setMark(g.id, true); void open(savedPw()); }}>
                סימון כבדיקה שלי
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-xl">רשימת דיוור ({stats.mailing.length})</h2>
        <p className="mt-1 text-sm text-muted-foreground">משלמים שסימנו שהם רוצים עדכונים ומבצעים. בכל מייל שיווקי צריך לתת אפשרות להסיר, ומי שביקש להסיר מוסר כאן.</p>
        {!stats.mailingReady ? (
          <p className="mt-2 text-sm text-gold">כדי לשמור את רשימת הדיוור צריך להריץ פעם אחת את קובץ ההגדרה ב־Supabase.</p>
        ) : stats.mailing.length ? (
          <>
            <button
              className="mt-3 rounded-full border border-border px-3 py-1 text-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(stats.mailing.map((m) => m.email).join(", "));
                  setCopiedList(true);
                  setTimeout(() => setCopiedList(false), 2000);
                } catch { /* clipboard blocked */ }
              }}
            >
              {copiedList ? "הרשימה הועתקה" : "העתקת כל המיילים"}
            </button>
            <ul className="mt-3 divide-y divide-border text-sm">
              {stats.mailing.map((m) => (
                <li key={m.email} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span dir="ltr">{m.email}</span>
                  <span className="whitespace-nowrap text-muted-foreground">{fmtDate(m.created_at)}</span>
                  <button
                    className="rounded-full border border-border px-2 py-0.5 text-xs"
                    onClick={async () => {
                      await unsubscribe({ data: { password: savedPw(), email: m.email } });
                      void open(savedPw());
                    }}
                  >
                    הסרה מהרשימה
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="mt-2 text-muted-foreground">עוד אין נרשמים</p>}
      </section>

      <section className="mt-6 rounded-2xl border-2 border-dashed border-border p-5">
        <h2 className="font-display text-xl">הבדיקות שלי ({stats.tests.length})</h2>
        <p className="mt-1 text-sm text-muted-foreground">משחקים ששיחקת בטלפון או במחשב שלך (בכל מכשיר שנכנסת ממנו לדף המנהל), משחקים ששולמו מהמייל שלך, ומשחקים שסימנת כבדיקה. הם לא נספרים בשום מספר למעלה.</p>
        {stats.tests.length ? (
          <ul className="mt-3 divide-y divide-border text-sm">
            {stats.tests.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{g.a} עם {g.b}</span>
                <span className="whitespace-nowrap text-muted-foreground">{g.status} · <Entry e={g.entry} /> · {fmtDate(g.at)}</span>
                <button className="rounded-full border border-border px-2 py-0.5 text-xs" onClick={() => { setMark(g.id, false); void open(savedPw()); }}>
                  זה לא בדיקה
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted-foreground">אין בדיקות</p>}
      </section>
      <p className="mt-6 text-center text-xs text-muted-foreground">הנתונים נספרים מ־{fmtDate(stats.from)}. הבדיקות שלך לא נספרות. "שילמו" = תשלומים שעברו דרך Grow.</p>
    </Shell>
  );
}

/** Paid in green, code in blue, free in grey, so the list shows at a glance who paid. */
function Entry({ e }: { e: string }) {
  const c = e === "שילמו" ? "text-sage font-bold" : e === "נכנסו עם קוד" ? "text-wine font-bold" : "";
  return <span className={c}>{e}</span>;
}
