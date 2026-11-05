import { compare, CURRENT_SET, type Answer } from "@/lib/questions";

/** Points per compared question: same answer = 1, worth talking about = 0.5, big gap = 0. */
export const POINTS = { common: 1, talk: 0.5, skip: 0 } as const;

/**
 * Match score from 1 to 10. Only questions both sides answered count;
 * health/emotional and skipped questions are left out (see compare()).
 * score = 1 + 9 × (points ÷ compared questions), rounded.
 */
export function matchScore(a: Answer[], b: Answer[]) {
  const items = compare(a, b, CURRENT_SET);
  const counts = { common: 0, talk: 0, skip: 0 };
  items.forEach((x) => counts[x.bucket]++);
  if (items.length === 0) return { score: 1, ...counts, total: 0 };
  const pts = items.reduce((s, x) => s + POINTS[x.bucket], 0);
  return { score: Math.round(1 + (9 * pts) / items.length), ...counts, total: items.length };
}
