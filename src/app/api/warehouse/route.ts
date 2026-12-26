import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaff } from "@/lib/access";
import { forbidden, readBody } from "@/lib/api";
import { SALES_AS_OF } from "@/lib/sales";
import { currentUser, ordersVisibleTo, store } from "@/lib/store";
import type { User } from "@/lib/types";
import { packingProblem, truckOrders } from "@/lib/warehouse";
import type { WorkEntry } from "@/lib/work";

const load = async (user: User) => truckOrders(await ordersVisibleTo(user), await store().workLog());

// The orders for Friday's truck.
export async function GET() {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("The warehouse is for Northfield staff.");
  return NextResponse.json({ asOf: SALES_AS_OF, orders: await load(user) });
}

const Step = z.discriminatedUnion("step", [
  z.object({ step: z.literal("pack"), orderId: z.string(), cases: z.record(z.string(), z.number().int().min(0).max(500)) }),
  z.object({ step: z.literal("release"), orderId: z.string() }),
  z.object({ step: z.literal("deliver"), orderId: z.string() }),
]);

// One step of one order. The server checks the order as it is now, not as the screen showed it.
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("The warehouse is for Northfield staff.");
  const body = await readBody(req, Step);
  if (body instanceof NextResponse) return body;
  const order = (await load(user)).find((o) => o.id === body.orderId);
  if (!order) return NextResponse.json({ error: "This order is not on the truck list." }, { status: 404 });

  const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });
  const entry = { subject: order.id, by: user.id, on: SALES_AS_OF };
  let work: WorkEntry;
  if (body.step === "pack") {
    const problem = packingProblem(order, body.cases);
    if (problem) return conflict(problem);
    work = { ...entry, kind: "packed", cases: body.cases };
  } else if (body.step === "release") {
    if (user.role !== "owner") return forbidden("Only the owner can release an order over the credit limit.");
    if (order.status !== "held") return conflict("This order is not on hold.");
    work = { ...entry, kind: "released" };
  } else {
    if (order.status !== "packed") return conflict("Only a packed order can be delivered.");
    work = { ...entry, kind: "delivered" };
  }
  if (!(await store().addWork(work))) return conflict("Somebody has just done this.");
  return NextResponse.json({ asOf: SALES_AS_OF, orders: await load(user) });
}
