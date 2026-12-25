import { NextResponse } from "next/server";
import { z } from "zod";
import { aiError, askClaude, type AiUsage } from "@/lib/ai";
import { mayCallClaude } from "@/lib/ai-limit";
import { readBody } from "@/lib/api";
import { CART_SYSTEM, CartSchema, cartChanges, cartPrompt, RECORDED_CART, SAMPLE_MESSAGE, toDraft, type CartAnswer } from "@/lib/order-text";
import { draftFrom } from "@/lib/reorder";
import { currentUser, customerOf, lastOrder } from "@/lib/store";

// A pasted text order becomes a draft cart. Nothing is ordered: the buyer reviews it on the Reorder screen.
export async function POST(req: Request) {
  const body = await readBody(req, z.object({ message: z.string().trim().min(10).max(4000) }));
  if (body instanceof NextResponse) return body;
  const last = await lastOrder(customerOf(await currentUser()).id);
  if (!last) return NextResponse.json({ error: "There is no earlier order to start from." }, { status: 400 });

  let answer: CartAnswer;
  let usage: AiUsage | undefined;
  const example = !(await mayCallClaude());
  if (example) {
    if (body.message !== SAMPLE_MESSAGE.trim()) return NextResponse.json({ error: "Claude is off right now. Use the sample message to see what it does." }, { status: 503 });
    answer = RECORDED_CART;
  } else {
    try {
      ({ data: answer, usage } = await askClaude("cart_from_text", CartSchema, CART_SYSTEM, cartPrompt(body.message, last)));
    } catch (e) {
      return aiError(e);
    }
  }
  const { draft, unknown } = toDraft(answer, last);
  return NextResponse.json({ draft, unknown, questions: answer.questions, changes: cartChanges(draftFrom(last), draft), usage, example });
}
