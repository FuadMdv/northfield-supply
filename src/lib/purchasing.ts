import { accountHealth, addDays } from "./accounts";
import { CATALOG } from "./catalog";
import { caseCost } from "./costs";
import { demoErp } from "./erp";
import { SALES_AS_OF, type Invoice } from "./sales";
import type { Category, Decision } from "./types";
import { findWork, type Cases, type WorkEntry } from "./work";

// What to order from suppliers, and when. Plain arithmetic: what customers bought in the last eight weeks
// gives the cases a week, the free stock divided by that gives the days left.

const WEEKS = 8;
/** Look again next Friday: anything that cannot wait until then goes into this order. */
const REVIEW_DAYS = 7;
/** Each order covers four weeks of sales after it arrives. */
const COVER_DAYS = 28;
/** Suppliers sell full layers of a pallet. */
const LAYER = 5;

export type Supplier = { id: string; name: string; leadDays: number; minimum: number; sells: Category[] };

export const SUPPLIERS: Supplier[] = [
  { id: "cressfield", name: "Cressfield Paper", leadDays: 9, minimum: 1500, sells: ["Paper"] },
  { id: "tarrant", name: "Tarrant Packaging", leadDays: 10, minimum: 1200, sells: ["Disposables", "Food storage"] },
  { id: "dunmere", name: "Dunmere Safety", leadDays: 6, minimum: 800, sells: ["Gloves", "Cleaning"] },
];

/** Cases already ordered from suppliers before today. They arrive on the restock date in the ERP. */
const ON_THE_WAY: Cases = { "SW-FC": 70, "GL-NIT-L": 24, "FS-FOIL18": 30, "PC-2OZ-BLK": 20 };

export type StockLine = {
  sku: string;
  supplierId: string;
  /** Free cases: orders on Friday's truck are already taken off. */
  onHand: number;
  perWeek: number;
  daysLeft: number;
  runsOutOn: string;
  onTheWay?: { cases: number; on: string };
  /** Cases to order now; 0 when it can wait. */
  suggested: number;
  caseCost: number;
};

/** The item customers took instead of a discontinued one, by the answers they gave. */
function successors(decisions: Decision[]): Map<string, string> {
  const votes = new Map<string, number>();
  for (const d of decisions) if (d.accepted) votes.set(`${d.discontinuedSku}>${d.offeredSku}`, (votes.get(`${d.discontinuedSku}>${d.offeredSku}`) ?? 0) + 1);
  const best = [...votes].sort((a, b) => a[1] - b[1]).map(([pair]) => pair.split(">") as [string, string]);
  return new Map(best);
}

/** Cases sold a week, without the customers who stopped buying. */
export function weeklyUse(ledger: Invoice[], decisions: Decision[], today = SALES_AS_OF): Map<string, number> {
  const from = addDays(today, -WEEKS * 7);
  const gone = new Set([...new Set(ledger.map((i) => i.customerId))].filter((id) => accountHealth(id, ledger, today)?.state === "quiet"));
  const instead = successors(decisions);
  const use = new Map<string, number>();
  for (const invoice of ledger) {
    if (invoice.on <= from || invoice.on > today || gone.has(invoice.customerId)) continue;
    for (const l of invoice.lines) {
      const sku = instead.get(l.sku) ?? l.sku;
      use.set(sku, (use.get(sku) ?? 0) + l.qty / WEEKS);
    }
  }
  return use;
}

/** Every item customers buy, the first to run out on top. */
export function stockPlan(ledger: Invoice[], decisions: Decision[], log: WorkEntry[], today = SALES_AS_OF): StockLine[] {
  const use = weeklyUse(ledger, decisions, today);
  // Portal orders placed today are not in the ERP's free stock yet.
  const promised = (sku: string) => ledger.filter((i) => i.on === today).flatMap((i) => i.lines).reduce((sum, l) => (l.sku === sku ? sum + l.qty : sum), 0);
  return CATALOG.filter((p) => !p.discontinued && use.has(p.sku))
    .map((p) => {
      const supplier = SUPPLIERS.find((s) => s.sells.includes(p.category))!;
      const purchase = findWork(log, "purchase", supplier.id);
      const stock = demoErp.stock(p.sku);
      const onHand = Math.max(0, stock.onHand - promised(p.sku));
      const perDay = use.get(p.sku)! / 7;
      const daysLeft = Math.floor(onHand / perDay);
      const ordered = purchase?.cases?.[p.sku];
      const onTheWay = ordered
        ? { cases: ordered, on: addDays(purchase.on, supplier.leadDays) }
        : ON_THE_WAY[p.sku] && stock.restockOn ? { cases: ON_THE_WAY[p.sku], on: stock.restockOn } : undefined;
      const canWait = daysLeft >= supplier.leadDays + REVIEW_DAYS;
      const missing = perDay * (supplier.leadDays + COVER_DAYS) - onHand;
      return {
        sku: p.sku,
        supplierId: supplier.id,
        onHand,
        perWeek: use.get(p.sku)!,
        daysLeft,
        runsOutOn: addDays(today, daysLeft),
        ...(onTheWay ? { onTheWay } : {}),
        suggested: onTheWay || canWait || purchase ? 0 : Math.ceil(missing / LAYER) * LAYER,
        caseCost: caseCost(p.sku),
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export const purchaseCost = (cases: Cases) => Object.entries(cases).reduce((sum, [sku, qty]) => sum + qty * caseCost(sku), 0);

/** Checks a purchase before it is recorded. Returns what is wrong, or nothing. */
export function purchaseProblem(supplier: Supplier, cases: Cases): string | undefined {
  const sold = new Set(CATALOG.filter((p) => !p.discontinued && supplier.sells.includes(p.category)).map((p) => p.sku));
  if (Object.keys(cases).some((sku) => !sold.has(sku))) return `${supplier.name} does not sell one of these items.`;
  if (purchaseCost(cases) < supplier.minimum) return `${supplier.name} takes orders from $${supplier.minimum.toLocaleString("en-US")}.`;
}
