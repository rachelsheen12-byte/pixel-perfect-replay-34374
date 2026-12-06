/**
 * Cleans an email typed on a phone: Hebrew keyboards and autofill often add invisible
 * direction marks (U+200E/U+200F etc.), spaces, or a trailing dot that make a valid address fail.
 */
export function cleanEmail(raw: string) {
  return raw
    .replace(/[​-‏‪-‮⁠-⁯﻿­]/g, "")
    .replace(/\s+/g, "")
    .replace(/[.,]+$/, "")
    .toLowerCase();
}

/** Loose shape check used before sending; the server re-checks. */
export function looksLikeEmail(email: string) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(email);
}
