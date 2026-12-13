/**
 * End-to-end encryption of the players' answers.
 * Each game has a random key that lives only in the players' browsers and in the game's links, after "#k="
 * (the part of a link after # never reaches the server). The server stores only the encrypted answers,
 * so nobody who can read the database, the owner included, can read them.
 * Why: the owner asked that no one but the two players, herself included, can read the answers.
 */

const MAP = "alexis:keys";

const b64u = {
  enc: (u: Uint8Array) =>
    btoa(String.fromCharCode(...u))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, ""),
  dec: (s: string) =>
    Uint8Array.from(
      atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)),
      (c) => c.charCodeAt(0),
    ),
};

export const KEY_RE = /^[A-Za-z0-9_-]{22}$/;

export function newKey() {
  return b64u.enc(crypto.getRandomValues(new Uint8Array(16)));
}

function readMap(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(MAP) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** The key this device holds for a game, if any. */
export function keyFor(gameId: string): string | null {
  const k = readMap()[gameId];
  return typeof k === "string" && KEY_RE.test(k) ? k : null;
}

export function saveKey(gameId: string, key: string) {
  if (!KEY_RE.test(key)) return;
  const m = readMap();
  m[gameId] = key;
  // Keep the newest 200 games.
  const entries = Object.entries(m).slice(-200);
  try {
    localStorage.setItem(MAP, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* storage blocked */
  }
}

/** The key in the page's address (#k=...), saved for this game so later visits without it still work. */
export function keyFromAddress(gameId: string): string | null {
  try {
    const k = /(?:^#|&)k=([A-Za-z0-9_-]{22})/.exec(window.location.hash || "")?.[1];
    if (k) {
      saveKey(gameId, k);
      return k;
    }
  } catch {
    /* storage blocked */
  }
  return keyFor(gameId);
}

/** "#k=..." to add to a game's link, or "" when this device has no key for it. */
export function keyHash(gameId: string) {
  const k = keyFor(gameId);
  return k ? `#k=${k}` : "";
}

const cache = new Map<string, Promise<CryptoKey>>();
function cryptoKey(k: string) {
  let p = cache.get(k);
  if (!p) {
    p = crypto.subtle.importKey("raw", b64u.dec(k), "AES-GCM", false, ["encrypt", "decrypt"]);
    cache.set(k, p);
  }
  return p;
}

export async function seal(k: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await cryptoKey(k),
      new TextEncoder().encode(JSON.stringify(value)),
    ),
  );
  const all = new Uint8Array(12 + ct.length);
  all.set(iv);
  all.set(ct, 12);
  return b64u.enc(all);
}

export async function unseal<T>(k: string, s: string): Promise<T> {
  const b = b64u.dec(s);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b.slice(0, 12) },
    await cryptoKey(k),
    b.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

/** This player's own full answers, kept on this device: the stored copy leaves out private answers they chose not to share. */
export function keepMine(gameId: string, stage: string, answers: unknown) {
  try {
    localStorage.setItem(`alexis:mine:${gameId}:${stage}`, JSON.stringify(answers));
  } catch {
    /* storage blocked */
  }
}
export function readMine<T>(gameId: string, stage: string): T | null {
  try {
    const v = localStorage.getItem(`alexis:mine:${gameId}:${stage}`);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
