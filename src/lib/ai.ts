import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/** Shape both AI summaries return. */
export const summaryShape = z.object({
  matches: z.array(z.string()).max(8),
  questions: z.array(z.string()).max(8),
});
export type Summary = z.infer<typeof summaryShape>;

const summarySchema = {
  type: "object",
  additionalProperties: false,
  required: ["matches", "questions"],
  properties: {
    matches: { type: "array", items: { type: "string" } },
    questions: { type: "array", items: { type: "string" } },
  },
} as const;

/** Thrown when Claude did not give a usable summary. `status` is the HTTP status when the API itself failed. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

let client: Anthropic | undefined;

/** Asks Claude for a {matches, questions} summary. Reads ANTHROPIC_API_KEY from the server environment. */
export async function generateSummary(system: string, prompt: string): Promise<Summary> {
  if (!process.env["ANTHROPIC_API_KEY"]) throw new AiError("Missing ANTHROPIC_API_KEY", 500);
  client ??= new Anthropic();
  let res;
  try {
    res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: summarySchema },
      },
      system,
      messages: [{ role: "user", content: prompt }],
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) throw new AiError(e.message, e.status);
    throw e;
  }
  if (res.stop_reason === "refusal") throw new AiError("refused");
  if (res.stop_reason === "max_tokens") throw new AiError("truncated");

  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  let j: { matches?: string[]; questions?: string[] } = {};
  try {
    j = JSON.parse(text);
  } catch {
    throw new AiError("bad json");
  }
  const parsed = summaryShape.safeParse({
    matches: j.matches?.slice(0, 8),
    questions: j.questions?.slice(0, 8),
  });
  if (!parsed.success) throw new AiError("bad shape");
  return parsed.data;
}
