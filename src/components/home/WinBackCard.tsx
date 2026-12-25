import { ArrowRight, Undo2 } from "lucide-react";
import type { AccountHealth } from "@/lib/accounts";
import { product } from "@/lib/catalog";
import { shortDate, usd } from "@/lib/format";
import { customerName, plural } from "../session";
import type { WinBack } from "./useDesk";

/** The largest customer who stopped buying: what happened, what it is worth, and one thing to do. */
export function WinBackCard({ winBack, account, onWrite }: { winBack?: WinBack; account?: AccountHealth; onWrite: () => void }) {
  if (!winBack || !account) {
    return (
      <section className="card win-back">
        <header className="card-head"><Undo2 className="icon" /><h2>Win back first</h2></header>
        <p>Nobody has stopped buying.</p>
      </section>
    );
  }

  const { lapsed, dropped, offer } = winBack;
  return (
    <section className="card win-back">
      <header className="card-head"><Undo2 className="icon" /><h2>Win back first</h2></header>
      <p className="win-back-name">{customerName(lapsed.customerId)}</p>
      <p>
        No order for {lapsed.daysSinceLast} days. They used to order every {lapsed.everyDays}.
        {dropped && ` ${product(dropped.sku).name} left their order after ${shortDate(dropped.lastBoughtOn)}.`}
      </p>

      <LastOrders account={account} />

      <dl>
        <div><dt>At risk a year</dt><dd>{usd(lapsed.yearlySalesAtRisk)}</dd></div>
        <div><dt>Average order</dt><dd>{usd(account.averageOrder)}</dd></div>
        {offer && <div><dt>Replacement to offer</dt><dd>{offer.product.name}, {usd(offer.price)}</dd></div>}
      </dl>
      <button className="button button-main" onClick={onWrite}>Review the message<ArrowRight className="icon" /></button>
      <p className="basis">Projected from {plural(lapsed.basedOn.orders, "order")}, {shortDate(lapsed.basedOn.from)} to {shortDate(lapsed.basedOn.to)}. A rough figure.</p>
    </section>
  );
}

/** Their orders as columns, then an empty place for each one that did not come. */
function LastOrders({ account }: { account: AccountHealth }) {
  const orders = account.orders.slice(-6);
  const missed = account.expected.slice(0, 6);
  const largest = Math.max(...orders.map((o) => o.revenue));
  return (
    <div className="last-orders" role="img" aria-label={`Last ${orders.length} orders, then ${missed.length} that did not come`}>
      {orders.map((o) => <i key={o.on} style={{ height: `${(o.revenue / largest) * 100}%` }} title={`${shortDate(o.on)}: ${usd(o.revenue)}`} />)}
      {missed.map((on) => <i key={on} className="missed" title={`${shortDate(on)}: no order`} />)}
    </div>
  );
}
