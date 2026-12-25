import type { Sale } from "./sales";

// Who is due to reorder, who stopped buying, and what each account earns. Plain arithmetic on past
// sales: a customer's rhythm is the usual gap between its orders, and the next one is due a gap later.

export type AccountState = "on time" | "late" | "quiet";

export type AccountHealth = {
  customerId: string;
  /** Usual number of days between orders. */
  everyDays: number;
  lastOn: string;
  nextOn: string;
  /** Days past the expected date; 0 or less means it is not due yet. */
  daysLate: number;
  /** Days without an order after which this customer counts as quiet. */
  quietAfterDays: number;
  state: AccountState;
  averageOrder: number;
  /** Average order times the orders in 30 days at the usual rhythm. */
  monthly: number;
  /** The same for a year. */
  yearly: number;
  /** Share of revenue left after what the goods cost. */
  margin: number;
  /** Every day with an order in the ledger, oldest first. */
  orders: { on: string; revenue: number }[];
  /** Dates an order was due and did not come; before that happens, just the next one. */
  expected: string[];
};

/** A customer who stopped buying, and what a year without them costs. */
export type LapsedCustomer = {
  customerId: string;
  lastOn: string;
  lastOrder: number;
  everyDays: number;
  daysSinceLast: number;
  daysLate: number;
  quietAfterDays: number;
  missedOrders: number;
  yearlySalesAtRisk: number;
  /** The history behind these numbers. A year projected from a few weeks is a rough figure. */
  basedOn: { orders: number; from: string; to: string };
};

/** The floor a new store starts with. Screens read the current one from the API: the owner can change it. */
export const MARGIN_FLOOR = 0.15;
/** Two gaps are the least that show a rhythm. */
export const MIN_ORDERS = 3;
/** A day or two late is normal; past this the account needs a call. */
const GRACE_DAYS = 2;

const DAY = 86_400_000;
export const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);

/** The value a given share of the way through the sorted list: 0.5 is the median. */
export function quantile(values: number[], share: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * share;
  const below = sorted[Math.floor(position)];
  return below + (sorted[Math.ceil(position)] - below) * (position % 1);
}

export type Rhythm = {
  everyDays: number;
  /** The middle half of the gaps lies between these two. */
  shortGap: number;
  longGap: number;
  lastOn: string;
  /** Two whole orders missed, and twice as long as this customer's longer gaps. */
  quietAfterDays: number;
};

/** The usual gap between orders. Orders on one day count once; with fewer than three days there is no rhythm. */
export function rhythm(dates: string[]): Rhythm | undefined {
  const orderDays = [...new Set(dates)].sort();
  if (orderDays.length < MIN_ORDERS) return undefined;
  const gaps = orderDays.slice(1).map((on, i) => days(orderDays[i], on));
  const everyDays = Math.round(quantile(gaps, 0.5));
  const longGap = Math.ceil(quantile(gaps, 0.75));
  return {
    everyDays,
    shortGap: Math.floor(quantile(gaps, 0.25)),
    longGap,
    lastOn: orderDays[orderDays.length - 1],
    quietAfterDays: Math.max(everyDays * 3, longGap * 2),
  };
}

/** Returns undefined with fewer than three order days. Credits for returns lower the sales but are not orders. */
export function accountHealth(customerId: string, ledger: Sale[], today: string): AccountHealth | undefined {
  const sales = ledger.filter((s) => s.customerId === customerId && s.on <= today).sort((a, b) => a.on.localeCompare(b.on));
  const purchases = sales.filter((s) => s.revenue > 0);
  const usual = rhythm(purchases.map((s) => s.on));
  if (!usual) return undefined;

  const { everyDays, lastOn, quietAfterDays } = usual;
  const byDay = new Map<string, number>();
  for (const s of purchases) byDay.set(s.on, (byDay.get(s.on) ?? 0) + s.revenue);

  const nextOn = addDays(lastOn, everyDays);
  const daysLate = days(nextOn, today);
  const revenue = sales.reduce((sum, s) => sum + s.revenue, 0);
  const cost = sales.reduce((sum, s) => sum + s.cost, 0);
  const averageOrder = revenue / byDay.size;

  return {
    customerId, everyDays, lastOn, nextOn, daysLate, quietAfterDays, averageOrder,
    state: days(lastOn, today) >= quietAfterDays ? "quiet" : daysLate > GRACE_DAYS ? "late" : "on time",
    monthly: (averageOrder * 30) / everyDays,
    yearly: (averageOrder * 365) / everyDays,
    margin: revenue > 0 ? (revenue - cost) / revenue : 0,
    orders: [...byDay].map(([on, revenue]) => ({ on, revenue })),
    expected: Array.from({ length: Math.max(0, Math.floor(daysLate / everyDays)) + 1 }, (_, n) => addDays(nextOn, n * everyDays)),
  };
}

/** Revenue expected in the next week: accounts due within it or a little late, not the ones gone quiet. */
export const expectedThisWeek = (accounts: AccountHealth[]) =>
  accounts.filter((a) => a.state !== "quiet" && a.daysLate >= -7).reduce((sum, a) => sum + a.averageOrder, 0);

/** The accounts gone quiet, the largest loss first. */
export const lapsedCustomers = (accounts: AccountHealth[]): LapsedCustomer[] =>
  accounts
    .filter((a) => a.state === "quiet")
    .map((a) => ({
      customerId: a.customerId,
      lastOn: a.lastOn,
      lastOrder: a.orders[a.orders.length - 1].revenue,
      everyDays: a.everyDays,
      daysSinceLast: a.daysLate + a.everyDays,
      daysLate: a.daysLate,
      quietAfterDays: a.quietAfterDays,
      missedOrders: a.expected.length,
      yearlySalesAtRisk: Math.round(a.yearly),
      basedOn: { orders: a.orders.length, from: a.orders[0].on, to: a.lastOn },
    }))
    .sort((a, b) => b.yearlySalesAtRisk - a.yearlySalesAtRisk);
