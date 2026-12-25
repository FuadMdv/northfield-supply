import { NextResponse } from "next/server";
import { isStaff, visibleCustomers } from "@/lib/access";
import { forbidden } from "@/lib/api";
import { orderMargin } from "@/lib/margins";
import { pricedOrders, SALES_AS_OF } from "@/lib/sales";
import { currentUser, ordersVisibleTo, store } from "@/lib/store";

// What each order earns and which ones are below the owner's floor, newest first. Orders waiting for
// approval are included: they can still be repriced.
export async function GET() {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("Margins are for Northfield staff.");

  const customerIds = new Set(visibleCustomers(user).map((c) => c.id));
  const [{ floor }, portalOrders] = await Promise.all([store().marginFloor(), ordersVisibleTo(user)]);
  const orders = pricedOrders(portalOrders)
    .filter((o) => customerIds.has(o.customerId))
    .sort((a, b) => b.on.localeCompare(a.on))
    .map((o) => orderMargin(o, floor));
  return NextResponse.json({ asOf: SALES_AS_OF, floor, canSetFloor: user.role === "owner", orders });
}
