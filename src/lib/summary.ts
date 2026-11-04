import { answerText, compare, isUsable, type Answer, type QuestionSet } from "@/lib/questions";

export type SummaryItem = { topic: string; question: string; mine: string; theirs: string; bucket: string };
export type PersonalSummary = { matches: string[]; questions: string[] };

/**
 * Only answers both sides agreed to share go to the AI.
 * Health/emotional answers count only when that person agreed to share them;
 * skipped, hidden and "prefer not to answer" are always left out.
 */
export function sharedItems(
  set: QuestionSet,
  mine: Answer[],
  myShare: boolean,
  theirs: Answer[],
  theirShare: boolean,
): SummaryItem[] {
  const scored = new Map(compare(mine, theirs, set).map((c) => [c.question.id, c.bucket as string]));
  return set.questions.flatMap((q, i) => {
    if (q.private && (!myShare || !theirShare)) return [];
    if (!isUsable(q, mine[i]) || !isUsable(q, theirs[i])) return [];
    return [
      {
        topic: q.topic,
        question: q.text,
        mine: answerText(q, mine[i]),
        theirs: answerText(q, theirs[i]),
        bucket: scored.get(q.id) ?? "private",
      },
    ];
  });
}
