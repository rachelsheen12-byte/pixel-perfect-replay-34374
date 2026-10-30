import { describe, expect, it } from "vitest";
import { QUESTIONS, ROUNDS, classify, compare, ending, roundSummary } from "@/lib/questions";

const byId = (id: number) => QUESTIONS.find((q) => q.id === id)!;

describe("alexis rules", () => {
  it("has 38 questions", () => expect(QUESTIONS.length).toBe(38));
  it("new round is last, with 8 questions", () => {
    const last = ROUNDS[ROUNDS.length - 1]!;
    expect(last.title).toBe("השאלות שלא תמיד שואלים לפני הדייט");
    expect(last.questions.length).toBe(8);
  });
  it("question 30 stays at index 29 for the ending", () => expect(QUESTIONS[29]!.id).toBe(30));
  it("round 6 summary counts similar and big gaps", () => {
    const a = Array(38).fill(0);
    const b = [...a];
    b[30] = 3; // politics: critical vs not at all
    b[36] = 1; // different way to resolve: category, not a gap
    const s = roundSummary(compare(a, b), 6);
    expect(s).toEqual({ total: 8, similar: 6, gaps: 1, close: 1 });
  });
  it("old 30-answer games skip round 6", () => expect(roundSummary(compare(Array(30).fill(0), Array(38).fill(0)), 6).total).toBe(0));
  it("same answer is common ground", () => expect(classify(byId(1), 0, 0)).toBe("common"));
  it("serious vs casual relationship is don't-skip", () => expect(classify(byId(1), 0, 2)).toBe("skip"));
  it("one side's deal-breaker is don't-skip", () => expect(classify(byId(25), 0, 3)).toBe("skip"));
  it("both yes to meeting", () => expect(ending(0, 0)).toBe("both"));
  it("one wants to clarify", () => expect(ending(0, 1)).toBe("clarify"));
  it("one says no", () => expect(ending(0, 3)).toBe("no"));
});

import { musicShouldPlay } from "@/lib/music";
describe("background music", () => {
  it("plays after the first tap", () => expect(musicShouldPlay({ started: true, muted: false, videosPlaying: 0 })).toBe(true));
  it("stops while a video plays", () => expect(musicShouldPlay({ started: true, muted: false, videosPlaying: 1 })).toBe(false));
  it("stays off when muted", () => expect(musicShouldPlay({ started: true, muted: true, videosPlaying: 0 })).toBe(false));
});
