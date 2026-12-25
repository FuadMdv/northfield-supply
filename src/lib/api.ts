import { NextResponse } from "next/server";
import { z } from "zod";

// Every route reads its body through a zod schema, so bad input gets a plain 400 and never reaches the rules.
export async function readBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T> | NextResponse> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "The request is not in the expected shape." }, { status: 400 });
  return parsed.data;
}

export const forbidden = (message: string) => NextResponse.json({ error: message }, { status: 403 });

export const DraftBody = z.object({
  draft: z.array(z.object({ sku: z.string(), qty: z.number().int().min(0).max(500), lastPrice: z.number().optional() })).max(80),
  choices: z.record(z.string(), z.string().nullable()),
});
