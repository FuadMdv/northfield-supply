import { NextResponse } from "next/server";
import { visibleCustomers } from "@/lib/access";
import { reorderForecasts } from "@/lib/forecast";
import { SALES_AS_OF, salesLedger } from "@/lib/sales";
import { currentUser, ordersVisibleTo } from "@/lib/store";

// When each item is needed again. A restaurant sees its own items, Northfield staff see their accounts.
export async function GET() {
  const user = await currentUser();
  const customerIds = visibleCustomers(user).map((c) => c.id);
  const forecasts = reorderForecasts(customerIds, salesLedger(await ordersVisibleTo(user)), SALES_AS_OF);
  return NextResponse.json({ asOf: SALES_AS_OF, forecasts });
}
