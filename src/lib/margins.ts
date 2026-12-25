import type { PricedOrder, SaleLine } from "./sales";

// What an order earns, line by line, against the lowest margin the owner allows. Money is added up in
// whole cents so that a sum of prices never drifts. Freight is not included: the ERP ledger has none.

export type MarginLine = SaleLine & {
  revenue: number;
  cost: number;
  /** Given away against the list price of that day, for the whole line. */
  discount: number;
  margin: number;
  /** Margin as a share of the price; null when nothing was charged. */
  marginShare: number | null;
  belowFloor: boolean;
  /** The lowest case price that keeps this line at the floor. */
  floorPrice: number;
};

/** The line that pulls an order below the floor the most, and the price that would repair the whole order. */
export type MarginCause = {
  sku: string;
  casePrice: number;
  /** How much more this line would have to bring in to reach the floor on its own. */
  shortfall: number;
  priceNeeded: number;
  /** One line cannot repair the order without going over its list price; raise the others to their floor price too. */
  aboveList: boolean;
};

export type OrderMargin = Omit<PricedOrder, "lines"> & {
  revenue: number;
  cost: number;
  discount: number;
  margin: number;
  marginShare: number | null;
  belowFloor: boolean;
  /** Set only when the order as a whole is below the floor. */
  cause: MarginCause | null;
  lines: MarginLine[];
};

const cents = (dollars: number) => Math.round(dollars * 100);
const share = (margin: number, revenue: number) => (revenue > 0 ? margin / revenue : null);

/** The floor in hundredths of a percent, so comparisons stay in whole numbers. */
const basisPoints = (floor: number) => Math.round(floor * 10_000);
/** The least revenue, in cents, that leaves the floor margin on this cost. */
const revenueAtFloor = (cost: number, floor: number) => Math.ceil((cost * 10_000) / (10_000 - basisPoints(floor)));
/** A credit (negative revenue) is a return, not a cheap sale. */
const isBelow = (revenue: number, cost: number, floor: number) =>
  revenue >= 0 && (revenue - cost) * 10_000 < basisPoints(floor) * revenue;

function marginLine(line: SaleLine, floor: number): MarginLine {
  const revenue = line.qty * cents(line.casePrice);
  const cost = line.qty * cents(line.caseCost);
  return {
    ...line,
    revenue: revenue / 100,
    cost: cost / 100,
    discount: (line.qty * cents(line.listPrice) - revenue) / 100,
    margin: (revenue - cost) / 100,
    marginShare: share(revenue - cost, revenue),
    belowFloor: isBelow(revenue, cost, floor),
    floorPrice: revenueAtFloor(cents(line.caseCost), floor) / 100,
  };
}

function findCause(lines: MarginLine[], revenue: number, cost: number, floor: number): MarginCause | null {
  const shortfall = (l: MarginLine) => revenueAtFloor(cents(l.cost), floor) - cents(l.revenue);
  const worst = lines.filter((l) => l.belowFloor && l.qty > 0).sort((a, b) => shortfall(b) - shortfall(a))[0];
  if (!worst) return null;
  const fromOtherLines = revenue - cents(worst.revenue);
  const priceNeeded = Math.ceil((revenueAtFloor(cost, floor) - fromOtherLines) / worst.qty);
  return {
    sku: worst.sku,
    casePrice: worst.casePrice,
    shortfall: shortfall(worst) / 100,
    priceNeeded: priceNeeded / 100,
    aboveList: priceNeeded > cents(worst.listPrice),
  };
}

/** `floor` is a share from 0 up to, but not including, 1. */
export function orderMargin({ lines: sold, ...order }: PricedOrder, floor: number): OrderMargin {
  const lines = sold.map((line) => marginLine(line, floor));
  const total = (pick: (l: MarginLine) => number) => lines.reduce((sum, l) => sum + cents(pick(l)), 0);
  const revenue = total((l) => l.revenue);
  const cost = total((l) => l.cost);
  const belowFloor = isBelow(revenue, cost, floor);
  return {
    ...order,
    revenue: revenue / 100,
    cost: cost / 100,
    discount: total((l) => l.discount) / 100,
    margin: (revenue - cost) / 100,
    marginShare: share(revenue - cost, revenue),
    belowFloor,
    cause: belowFloor ? findCause(lines, revenue, cost, floor) : null,
    lines,
  };
}
