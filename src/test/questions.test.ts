import { describe, expect, it } from "vitest";
import { QUESTIONS, classify, ending } from "@/lib/questions";

const byId = (id: number) => QUESTIONS.find((q) => q.id === id)!;

describe("alexis rules", () => {
  it("has 30 questions", () => expect(QUESTIONS.length).toBe(30));
  it("same answer is common ground", () => expect(classify(byId(1), 0, 0)).toBe("common"));
  it("serious vs casual relationship is don't-skip", () => expect(classify(byId(1), 0, 2)).toBe("skip"));
  it("one side's deal-breaker is don't-skip", () => expect(classify(byId(25), 0, 3)).toBe("skip"));
  it("both yes to meeting", () => expect(ending(0, 0)).toBe("both"));
  it("one wants to clarify", () => expect(ending(0, 1)).toBe("clarify"));
  it("one says no", () => expect(ending(0, 3)).toBe("no"));
});
