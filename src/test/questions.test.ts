import { describe, expect, it } from "vitest";
import {
  FULL_SET,
  PILOT_SET,
  CURRENT_SET,
  LEGACY_SET,
  V2_SET,
  QUESTIONS,
  ROUNDS,
  SKIPPED,
  classify,
  compare,
  ending,
  roundSummary,
  validAnswers,
} from "@/lib/questions";

const byId = (id: number) => V2_SET.questions.find((q) => q.id === id)!;
const legacyById = (id: number) => LEGACY_SET.questions.find((q) => q.id === id)!;

describe("30-question games (v2)", () => {
  it("has 30 questions in 6 chapters, in order", () => {
    expect(V2_SET.total).toBe(30);
    expect(V2_SET.rounds.length).toBe(6);
    expect(V2_SET.questions.map((q) => q.id)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });
  it("questions 9, 10, 20, 24, 25, 27 can be skipped", () =>
    expect(V2_SET.questions.filter((q) => q.optional).map((q) => q.id)).toEqual([9, 10, 20, 24, 25, 27]));
  it("only education allows several answers", () => expect(V2_SET.questions.filter((q) => q.multi).map((q) => q.id)).toEqual([8]));
  it("health and emotional answers never count in the match", () => {
    const a = Array(30).fill(0);
    const b = [...a];
    b[23] = 2;
    b[24] = 2;
    const ids = compare(a, b, V2_SET).map((x) => x.question.id);
    expect(ids).not.toContain(24);
    expect(ids).not.toContain(25);
  });
  it("skipped and 'prefer not to answer' are left out", () => {
    const a = Array(30).fill(0);
    const b = [...a];
    b[8] = SKIPPED;
    b[9] = 3; // מעדיף לא לענות
    const ids = compare(a, b, V2_SET).map((x) => x.question.id);
    expect(ids).not.toContain(9);
    expect(ids).not.toContain(10);
  });
  it("a skip is refused on a required question", () => {
    const a: number[] = Array(30).fill(0);
    a[7] = [0] as unknown as number;
    expect(validAnswers(V2_SET, a)).toBe(true);
    a[0] = SKIPPED;
    expect(validAnswers(V2_SET, a)).toBe(false);
  });
  it("serious relationship vs casual is don't-skip", () => expect(classify(byId(2), 0, 2)).toBe("skip"));
  it("same education choices are common ground", () => expect(classify(byId(8), [2, 3], [3, 2])).toBe("common"));
});

describe("current 25-question game (v5)", () => {
  it("has 25 questions in 5 chapters", () => {
    expect(FULL_SET.total).toBe(25);
    expect(FULL_SET.rounds.length).toBe(5);
    expect(new Set(FULL_SET.questions.map((q) => q.id)).size).toBe(25);
  });
  it("repeats none of the free questions", () => {
    const free = new Set(TRIAL_SET.questions.map((q) => q.id));
    expect(FULL_SET.questions.some((q) => free.has(q.id))).toBe(false);
  });
  it("pilot game is all 30 questions in one go", () => {
    expect(PILOT_SET.total).toBe(30);
    expect(new Set(PILOT_SET.questions.map((q) => q.id)).size).toBe(30);
    expect(PILOT_SET.trial).toBeFalsy();
  });
  it("asks nothing sensitive (sex life, drugs, alcohol, income)", () => {
    for (const s of [FULL_SET.questions, TRIAL_SET.questions]) expect(s.some((q) => [3, 9, 19, 20].includes(q.id))).toBe(false);
    expect(FULL_SET.questions.every((q) => q.id >= 61 && q.id <= 85)).toBe(true);
  });
  it("asks nothing about religion, politics or health", () => {
    for (const s of [QUESTIONS, TRIAL_SET.questions]) expect(s.some((q) => [24, 25, 26, 27].includes(q.id))).toBe(false);
  });
  it("has no health questions any more", () => expect(QUESTIONS.some((q) => q.private)).toBe(false));
  it("every question is one tap (no multi-choice)", () => expect(QUESTIONS.some((q) => q.multi)).toBe(false));
  it("all-first answers are valid", () => expect(validAnswers(CURRENT_SET, QUESTIONS.map((q) => (q.multi ? [0] : 0)))).toBe(true));
});

describe("old 38-question games", () => {
  it("still have 38 questions", () => expect(LEGACY_SET.total).toBe(38));
  it("round 6 summary counts similar and big gaps", () => {
    const a = Array(38).fill(0);
    const b = [...a];
    b[30] = 3;
    b[36] = 1;
    expect(roundSummary(compare(a, b, LEGACY_SET), 6)).toEqual({ total: 8, similar: 6, gaps: 1, close: 1 });
  });
  it("one side's deal-breaker is don't-skip", () => expect(classify(legacyById(25), 0, 3)).toBe("skip"));
  it("both yes to meeting", () => expect(ending(0, 0)).toBe("both"));
  it("one says no", () => expect(ending(0, 3)).toBe("no"));
});

import { musicShouldPlay } from "@/lib/music";
describe("background music", () => {
  it("plays after the first tap", () => expect(musicShouldPlay({ started: true, muted: false, videosPlaying: 0 })).toBe(true));
  it("stops while a video plays", () => expect(musicShouldPlay({ started: true, muted: false, videosPlaying: 1 })).toBe(false));
  it("stays off when muted", () => expect(musicShouldPlay({ started: true, muted: true, videosPlaying: 0 })).toBe(false));
});

import { sharedItems } from "@/lib/summary";
describe("personal AI summary input", () => {
  const all = Array(30).fill(0);
  it("leaves out health answers when one side did not share", () => {
    const topics = sharedItems(V2_SET, all, true, all, false).map((x) => x.question);
    expect(topics).not.toContain(byId(24).text);
    expect(topics).not.toContain(byId(25).text);
  });
  it("includes health answers when both shared", () => {
    const topics = sharedItems(V2_SET, all, true, all, true).map((x) => x.question);
    expect(topics).toContain(byId(24).text);
  });
  it("leaves out skipped answers", () => {
    const b = [...all];
    b[8] = SKIPPED;
    expect(sharedItems(V2_SET, all, true, b, true).map((x) => x.question)).not.toContain(byId(9).text);
  });
});

import { TRIAL_SET, FREE_COUNT } from "@/lib/questions";
import { cleanEmail, looksLikeEmail } from "@/lib/email";

describe("free stage and email", () => {
  it("has five free questions that validate on their own", () => {
    expect(FREE_COUNT).toBe(5);
    expect(TRIAL_SET.trial).toBe(true);
    expect(validAnswers(TRIAL_SET, [0, 1, 2, 0, 3])).toBe(true);
    expect(validAnswers(TRIAL_SET, [0, 1, 2, 0])).toBe(false);
  });
  it("cleans invisible marks and spaces a phone may add", () => {
    expect(cleanEmail("‎Rachel@Gmail.com ‏")).toBe("rachel@gmail.com");
    expect(cleanEmail("rachel @gmail.com.")).toBe("rachel@gmail.com");
    expect(looksLikeEmail(cleanEmail("‫rachel@walla.co.il‬"))).toBe(true);
    expect(looksLikeEmail("rachel@gmail")).toBe(false);
  });
});
