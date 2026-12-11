import { describe, expect, it } from "vitest";
import {
  CURRENT_SET,
  V2_SET,
  getSet,
  LEGACY_SET,
  QUESTIONS,
  ROUNDS,
  SKIPPED,
  classify,
  compare,
  ending,
  roundSummary,
  validAnswers,
} from "@/lib/questions";

const byId = (id: number) => QUESTIONS.find((q) => q.id === id)!;
const legacyById = (id: number) => LEGACY_SET.questions.find((q) => q.id === id)!;

const v2ById = (id: number) => V2_SET.questions.find((q) => q.id === id)!;

describe("current 25-question set", () => {
  it("has 25 questions in 5 chapters, no health questions", () => {
    expect(QUESTIONS.length).toBe(25);
    expect(ROUNDS.length).toBe(5);
    expect(QUESTIONS.map((q) => q.id)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 31, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 26, 27, 28, 29, 30]);
    expect(QUESTIONS.some((q) => q.private)).toBe(false);
  });
  it("questions 9, 20, 27 can be skipped", () =>
    expect(QUESTIONS.filter((q) => q.optional).map((q) => q.id)).toEqual([9, 20, 27]));
  it("only education allows several answers", () => expect(QUESTIONS.filter((q) => q.multi).map((q) => q.id)).toEqual([8]));
  it("skipped and 'prefer not to answer' are left out", () => {
    const a = Array(25).fill(0);
    const b = [...a];
    b[7] = 3; // מעדיף לא לענות
    b[16] = SKIPPED;
    const ids = compare(a, b).map((x) => x.question.id);
    expect(ids).not.toContain(9);
    expect(ids).not.toContain(20);
  });
  it("a skip is refused on a required question", () => {
    const a: number[] = Array(25).fill(0);
    a[6] = [0] as unknown as number;
    expect(validAnswers(CURRENT_SET, a)).toBe(true);
    a[0] = SKIPPED;
    expect(validAnswers(CURRENT_SET, a)).toBe(false);
  });
  it("serious relationship vs casual is don't-skip", () => expect(classify(byId(2), 0, 2)).toBe("skip"));
  it("same education choices are common ground", () => expect(classify(byId(8), [2, 3], [3, 2])).toBe("common"));
  it("getSet picks each version", () => {
    expect(getSet("v3").total).toBe(25);
    expect(getSet("v2").total).toBe(30);
    expect(getSet("legacy").total).toBe(38);
  });
});

describe("30-question games already answered", () => {
  it("still have 30 questions in 6 chapters", () => {
    expect(V2_SET.total).toBe(30);
    expect(V2_SET.rounds.length).toBe(6);
  });
  it("health and emotional answers never count in the match", () => {
    const a = Array(30).fill(0);
    const b = [...a];
    b[23] = 2;
    b[24] = 2;
    const ids = compare(a, b, V2_SET).map((x) => x.question.id);
    expect(ids).not.toContain(24);
    expect(ids).not.toContain(25);
  });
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
    expect(topics).not.toContain(v2ById(24).text);
    expect(topics).not.toContain(v2ById(25).text);
  });
  it("includes health answers when both shared", () => {
    const topics = sharedItems(V2_SET, all, true, all, true).map((x) => x.question);
    expect(topics).toContain(v2ById(24).text);
  });
  it("leaves out skipped answers", () => {
    const a = Array(25).fill(0);
    const b = [...a];
    b[7] = SKIPPED;
    expect(sharedItems(CURRENT_SET, a, true, b, true).map((x) => x.question)).not.toContain(byId(9).text);
  });
});
