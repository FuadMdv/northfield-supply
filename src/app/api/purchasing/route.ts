import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaff } from "@/lib/access";
import { forbidden, readBody } from "@/lib/api";
import { purchaseProblem, stockPlan, SUPPLIERS } from "@/lib/purchasing";
import { SALES_AS_OF, salesLedger } from "@/lib/sales";
import { currentUser, store } from "@/lib/store";
import { CUSTOMERS } from "@/lib/seed";

async function plan() {
  const [orders, decisions, log] = await Promise.all([store().ordersOf(CUSTOMERS.map((c) => c.id)), store().decisions(), store().workLog()]);
  return {
    asOf: SALES_AS_OF,
    items: stockPlan(salesLedger(orders), decisions, log),
    suppliers: SUPPLIERS.map(({ id, name, leadDays, minimum }) => ({ id, name, leadDays, minimum, ordered: log.find((e) => e.kind === "purchase" && e.subject === id)?.cases })),
  };
}

// What runs out and when. It shows what goods cost, so it is for Northfield staff only.
export async function GET() {
  if (!isStaff(await currentUser())) return forbidden("Purchasing is for Northfield staff.");
  return NextResponse.json(await plan());
}

const Purchase = z.object({ supplierId: z.string(), cases: z.record(z.string(), z.number().int().min(1).max(500)) });

// The owner approves an order to a supplier. The demo records it; it does not send anything.
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (user.role !== "owner") return forbidden("Only the owner approves orders to suppliers.");
  const body = await readBody(req, Purchase);
  if (body instanceof NextResponse) return body;
  const supplier = SUPPLIERS.find((s) => s.id === body.supplierId);
  if (!supplier) return NextResponse.json({ error: "There is no such supplier." }, { status: 404 });
  const problem = purchaseProblem(supplier, body.cases);
  if (problem) return NextResponse.json({ error: problem }, { status: 409 });
  const added = await store().addWork({ kind: "purchase", subject: supplier.id, by: user.id, on: SALES_AS_OF, cases: body.cases });
  if (!added) return NextResponse.json({ error: `Today's order to ${supplier.name} is already approved.` }, { status: 409 });
  return NextResponse.json(await plan());
}
