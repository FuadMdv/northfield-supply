import { NextResponse } from "next/server";
import { isStaff, visibleCustomers } from "@/lib/access";
import { accountHealth, lapsedCustomers } from "@/lib/accounts";
import { forbidden } from "@/lib/api";
import { SALES_AS_OF, salesLedger } from "@/lib/sales";
import { currentUser, ordersVisibleTo } from "@/lib/store";

// Customers who stopped buying, judged by their own rhythm. Those with too few orders to judge are listed apart.
export async function GET() {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("Customer health is for Northfield staff.");

  const ledger = salesLedger(await ordersVisibleTo(user));
  const checked = visibleCustomers(user).map((c) => ({ customerId: c.id, health: accountHealth(c.id, ledger, SALES_AS_OF) }));
  return NextResponse.json({
    asOf: SALES_AS_OF,
    lapsed: lapsedCustomers(checked.flatMap(({ health }) => health ?? [])),
    notEnoughOrders: checked.filter(({ health }) => !health).map(({ customerId }) => customerId),
  });
}
