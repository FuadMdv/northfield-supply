import { NextResponse } from "next/server";
import { z } from "zod";
import { visibleCustomers } from "@/lib/access";
import { aiError, askClaude, type AiUsage } from "@/lib/ai";
import { mayCallClaude } from "@/lib/ai-limit";
import { forbidden, readBody } from "@/lib/api";
import { bySku } from "@/lib/catalog";
import { demoErp } from "@/lib/erp";
import { currentUser, customerOf, lastOrder } from "@/lib/store";
import { candidates, RANK_SYSTEM, rankPrompt, RankSchema, RECORDED_RANKINGS, toOffers, type Ranking } from "@/lib/substitutes";

// Replacements for one discontinued item, ranked by Claude with a reason each. Staff may name the customer they are for.
export async function POST(req: Request) {
  const body = await readBody(req, z.object({ sku: z.string(), customerId: z.string().optional() }));
  if (body instanceof NextResponse) return body;
  const item = bySku.get(body.sku);
  if (!item?.discontinued) return NextResponse.json({ error: "That item is not discontinued." }, { status: 400 });

  const user = await currentUser();
  const customer = body.customerId ? visibleCustomers(user).find((c) => c.id === body.customerId) : customerOf(user);
  if (!customer) return forbidden("You do not manage this customer.");
  const list = candidates(item, customer, demoErp);
  const lastPrice = (await lastOrder(customer.id))?.lines.find((l) => l.sku === item.sku)?.casePrice ?? demoErp.casePrice(customer.id, item.sku);

  let ranking: Ranking | null = null;
  let usage: AiUsage | undefined;
  let example = false;
  if (list.length > 1 && (await mayCallClaude())) {
    try {
      ({ data: ranking, usage } = await askClaude("rank_substitutes", RankSchema, RANK_SYSTEM, rankPrompt(item, list)));
    } catch (e) {
      return aiError(e);
    }
  } else if (list.length > 1) {
    ranking = RECORDED_RANKINGS[item.sku] ?? null;
    example = ranking !== null;
  }
  return NextResponse.json({ ...toOffers(item, lastPrice, list, ranking), usage, example });
}
