import { NextResponse } from "next/server";
import { isStaff, visibleCustomers } from "@/lib/access";
import { forbidden } from "@/lib/api";
import { accountHealth, type AccountHealth } from "@/lib/accounts";
import { SALES_AS_OF, salesLedger } from "@/lib/sales";
import { SHORTAGES } from "@/lib/seed";
import { currentUser, ordersVisibleTo, store } from "@/lib/store";
import type { ReplacementStat } from "@/lib/types";

// What Northfield's own staff see: who is due, late or quiet, which replacements customers refuse, and what runs short.
export async function GET() {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("The back office is for Northfield staff.");

  const stats = new Map<string, ReplacementStat>();
  for (const d of await store().decisions()) {
    const key = `${d.discontinuedSku}>${d.offeredSku}`;
    const stat = stats.get(key) ?? { discontinuedSku: d.discontinuedSku, offeredSku: d.offeredSku, accepted: 0, refused: 0, refusedBy: [] };
    if (d.accepted) stat.accepted++;
    else {
      stat.refused++;
      if (!stat.refusedBy.includes(d.customerId)) stat.refusedBy.push(d.customerId);
    }
    stats.set(key, stat);
  }
  const replacements = [...stats.values()].sort((a, b) => b.refused - a.refused);

  const ledger = salesLedger(await ordersVisibleTo(user));
  const accounts = visibleCustomers(user)
    .map((c) => accountHealth(c.id, ledger, SALES_AS_OF))
    .filter((a): a is AccountHealth => a !== undefined)
    .sort((a, b) => b.daysLate - a.daysLate);
  const { floor: marginFloor } = await store().marginFloor();
  return NextResponse.json({ accounts, marginFloor, asOf: SALES_AS_OF, replacements, shortages: SHORTAGES });
}
