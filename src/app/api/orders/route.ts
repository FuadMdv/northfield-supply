import { NextResponse } from "next/server";
import { z } from "zod";
import { DraftBody, forbidden, readBody } from "@/lib/api";
import { bySku } from "@/lib/catalog";
import { demoErp } from "@/lib/erp";
import { checkSend, rebuild } from "@/lib/reorder";
import { currentUser, customerOf, ordersOfCustomer, store, withBalance } from "@/lib/store";
import type { Decision } from "@/lib/types";
import { SALES_AS_OF } from "@/lib/sales";

export async function GET() {
  const customer = customerOf(await currentUser());
  return NextResponse.json(await ordersOfCustomer(customer.id));
}

const SendBody = DraftBody.extend({
  decisions: z.array(z.object({ discontinuedSku: z.string(), offeredSku: z.string(), accepted: z.boolean() })).max(20),
});

// Sending an order. The server rebuilds it from the draft and runs the same checks the screen shows,
// so prices, limits and roles cannot be changed from the browser.
export async function POST(req: Request) {
  const body = await readBody(req, SendBody);
  if (body instanceof NextResponse) return body;
  const user = await currentUser();
  const customer = await withBalance(customerOf(user));

  let rebuilt;
  try {
    rebuilt = rebuild(customer.id, body.draft, body.choices, demoErp);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const check = checkSend(rebuilt, user, customer);
  if (!check.ok) return forbidden(check.reason);

  // The demo stays on the day its ledger ends, so a new order lines up with prices, stock and history.
  const today = SALES_AS_OF;
  // Only answers about a real discontinued item and a real catalog item are kept.
  const decisions: Decision[] = body.decisions
    .filter((d) => bySku.get(d.discontinuedSku)?.discontinued && bySku.has(d.offeredSku))
    .map((d) => ({ customerId: customer.id, ...d, on: today }));

  const order = await store().addOrder({
    customerId: customer.id,
    placedBy: user.id,
    placedOn: today,
    status: check.needsApproval ? "waiting" : "sent",
    lines: rebuilt.lines.map((l) => ({ sku: l.sku, qty: l.qty, casePrice: l.price })),
    total: rebuilt.total,
  }, decisions);
  return NextResponse.json(order);
}
