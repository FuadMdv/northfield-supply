import { NextResponse } from "next/server";
import { DraftBody, readBody } from "@/lib/api";
import { demoErp } from "@/lib/erp";
import { checkSend, draftFrom, rebuild } from "@/lib/reorder";
import { currentUser, customerOf, lastOrder, withBalance } from "@/lib/store";

// The last order, as a draft to start from.
export async function GET() {
  const user = await currentUser();
  const last = await lastOrder(customerOf(user).id);
  return NextResponse.json({ last, draft: last ? draftFrom(last) : [] });
}

// The draft rebuilt against today's prices and stock, and whether this user may send it.
export async function POST(req: Request) {
  const body = await readBody(req, DraftBody);
  if (body instanceof NextResponse) return body;
  const user = await currentUser();
  const customer = await withBalance(customerOf(user));
  try {
    const rebuilt = rebuild(customer.id, body.draft, body.choices, demoErp);
    return NextResponse.json({ rebuilt, check: checkSend(rebuilt, user, customer) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
