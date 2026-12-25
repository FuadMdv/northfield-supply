import { NextResponse } from "next/server";
import { z } from "zod";
import { forbidden, readBody } from "@/lib/api";
import { currentUser, store } from "@/lib/store";

// An approver OKs or declines an order that went over the buyer's limit.
export async function PATCH(req: Request, ctx: RouteContext<"/api/orders/[id]">) {
  const body = await readBody(req, z.object({ action: z.enum(["approve", "decline"]) }));
  if (body instanceof NextResponse) return body;
  const user = await currentUser();
  if (user.role !== "approver") return forbidden("Only an approver can do this.");

  const { id } = await ctx.params;
  const order = await store().decide(id, user.customerId, body.action === "approve" ? "sent" : "declined", user.id);
  if (!order) return NextResponse.json({ error: "There is no order waiting for approval with this number." }, { status: 409 });
  return NextResponse.json(order);
}
