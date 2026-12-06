// The paid game waiting for Grow, so /paid can send the buyer back into it.
const KEY = "pendingPaidGame";

export function savePendingGame(id: string, token: string) {
  localStorage.setItem(KEY, JSON.stringify({ id, token }));
}

export function readPendingGame(): { id: string; token: string } | null {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) || "null");
    return g && typeof g.id === "string" && typeof g.token === "string" ? g : null;
  } catch {
    return null;
  }
}
