/**
 * "My games": the games this device has played, kept in the browser only.
 * Why: there are no accounts, so the device is the only thing that knows which games are yours.
 * Removing a game here only hides it on this device; the game itself and the other player's list stay.
 */
export type MyGame = { id: string; token: string; me: string; other: string; pct: number | null; trial: boolean; at: number };

const KEY = "alexis:games";

export function myGames(): MyGame[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((g) => g && typeof g.id === "string" && typeof g.token === "string") : [];
  } catch {
    return [];
  }
}

function save(list: MyGame[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}
}

/** Adds or updates a game, newest first. A known percentage is kept when a later visit has none yet. */
export function rememberGame(g: Omit<MyGame, "at" | "pct"> & { pct?: number | null }) {
  const list = myGames();
  // One game has two sides; when both are opened on the same phone, each side is kept as its own entry.
  const same = (x: MyGame) => x.id === g.id && x.token === g.token;
  const old = list.find(same);
  const pct = g.pct ?? (old && old.trial === g.trial ? old.pct : null);
  save([{ ...g, pct, at: Date.now() }, ...list.filter((x) => !same(x))]);
}

export function forgetGame(id: string, token: string) {
  save(myGames().filter((x) => !(x.id === id && x.token === token)));
}

/** Match percentage: full credit for common ground, half for "worth talking about", none for a big gap. */
export function matchPct(buckets: string[]) {
  if (!buckets.length) return 0;
  const score = buckets.reduce((t, b) => t + (b === "common" ? 1 : b === "talk" ? 0.5 : 0), 0);
  return Math.round((score / buckets.length) * 100);
}
