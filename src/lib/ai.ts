import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";

export const MODEL = "claude-opus-5-5";
// USD per million tokens for MODEL (Anthropic price list, Dec 2026).
const PRICE_PER_MTOK = { input: 4, output: 20 };

// What one AI call took: shown under each AI result and written to the server log.
export type AiUsage = { task: string; ms: number; inputTokens: number; outputTokens: number; costUsd: number };

// One structured call to Claude; the schema is enforced by the API and checked again with zod.
export async function askClaude<T extends z.ZodType>(
  task: string,
  schema: T,
  system: string,
  user: string,
): Promise<{ data: z.infer<T>; usage: AiUsage }> {
  const { $schema: _drop, ...json } = z.toJSONSchema(schema, { target: "draft-7" });
  void _drop;
  const started = Date.now();
  const res = await new Anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: json } },
    system,
    messages: [{ role: "user", content: user }],
  });
  const usage = measure(task, started, res.usage.input_tokens, res.usage.output_tokens);
  console.info(JSON.stringify({ event: "ai_call", ...usage, stop: res.stop_reason }));

  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  const text = res.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("Empty answer from the model.");
  return { data: schema.parse(JSON.parse(text.text)), usage };
}

function measure(task: string, started: number, inputTokens: number, outputTokens: number): AiUsage {
  const costUsd = (inputTokens * PRICE_PER_MTOK.input + outputTokens * PRICE_PER_MTOK.output) / 1_000_000;
  return { task, ms: Date.now() - started, inputTokens, outputTokens, costUsd: Math.round(costUsd * 10_000) / 10_000 };
}

export function aiError(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError || /authentication method|api key/i.test((e as Error).message))
    return NextResponse.json({ error: "Claude is switched off: set ANTHROPIC_API_KEY on the server." }, { status: 503 });
  if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "AI is busy, try again in a minute." }, { status: 429 });
  if (e instanceof Anthropic.APIError) return NextResponse.json({ error: "AI service error, try again." }, { status: 502 });
  return NextResponse.json({ error: (e as Error).message }, { status: 500 });
}

/** No key means demo mode: screens show the recorded answer for their sample input. */
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
