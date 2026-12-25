import { useEffect, useState } from "react";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import type { AccountHealth } from "@/lib/accounts";
import { product } from "@/lib/catalog";
import { everyWords, itemsDue, nextOrder } from "@/lib/desk";
import { percent, shortDate, usd } from "@/lib/format";
import type { OrderMargin } from "@/lib/margins";
import { CUSTOMERS } from "@/lib/seed";
import type { User } from "@/lib/types";
import { ReorderMessage, WinBackMessage } from "../home/MessagePanel";
import { useDesk, type Desk } from "../home/useDesk";
import { plural } from "../session";
import { PageHead } from "../ui";

/** The column of the order that has not come yet. */
const NEXT = "next";

/** One account: its orders over time, what each one earned, and what it will need next. */
export function CustomerView({ customerId, user, onBack }: { customerId: string; user: User; onBack: () => void }) {
  const { desk, error } = useDesk();
  const [orders, setOrders] = useState<OrderMargin[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/margins")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Margins unavailable"))))
      .then((data: { orders: OrderMargin[] }) => setOrders(data.orders.filter((o) => o.customerId === customerId && o.status !== "waiting").toReversed()))
      .catch(() => setFailed(true));
  }, [customerId]);

  if (error || failed) return <p className="error" role="alert">{error ?? "Could not load this customer. Refresh the page."}</p>;
  const account = desk?.accounts.find((a) => a.customerId === customerId);
  if (!desk || !orders) return <p className="quiet">Loading the customer…</p>;
  if (!account) return <p className="quiet">There are too few orders to show a rhythm yet.</p>;
  return <Account desk={desk} account={account} orders={orders} user={user} onBack={onBack} />;
}

function Account({ desk, account, orders, user, onBack }: { desk: Desk; account: AccountHealth; orders: OrderMargin[]; user: User; onBack: () => void }) {
  const [selectedId, setSelectedId] = useState(orders[orders.length - 1].id);
  const [writing, setWriting] = useState(false);
  const customer = CUSTOMERS.find((c) => c.id === account.customerId)!;
  const lapsed = desk.lapsed.find((l) => l.customerId === account.customerId);
  const selected = orders.find((o) => o.id === selectedId);
  const close = () => setWriting(false);

  return (
    <>
      <button className="link back" onClick={onBack}><ArrowLeft className="icon" />All customers</button>
      <PageHead title={customer.name} note={customer.address}>
        <button className="button button-main" onClick={() => setWriting(true)}><MessageSquareText className="icon" />{lapsed ? "Write to win them back" : "Write a reminder"}</button>
      </PageHead>

      <section className="card account-card">
        <dl>
          <div>
            <dt>{lapsed ? "Last order" : "Next order"}</dt>
            <dd>{shortDate(lapsed ? lapsed.lastOn : account.nextOn)}</dd>
            <dd className={account.state === "on time" ? undefined : "bad"}>
              {lapsed ? `${lapsed.daysSinceLast} days ago` : account.daysLate > 0 ? `${plural(account.daysLate, "day")} late` : `They order ${everyWords(account.everyDays)}`}
            </dd>
          </div>
          <div><dt>Average order</dt><dd>{usd(account.averageOrder)}</dd></div>
          <div>
            <dt>Margin before freight</dt>
            <dd>{percent(account.margin)}</dd>
            {account.margin < desk.marginFloor && <dd className="bad">Floor is {percent(desk.marginFloor)}</dd>}
          </div>
        </dl>
        <OrderColumns orders={orders} account={account} selectedId={selectedId} onSelect={setSelectedId} />
      </section>

      {selected ? <OrderLines order={selected} floor={desk.marginFloor} /> : <NextItems desk={desk} account={account} />}

      {writing && (lapsed
        ? <WinBackMessage desk={desk} repName={user.name} lapsed={lapsed} onClose={close} />
        : <ReorderMessage desk={desk} repName={user.name} entry={nextOrder(account)} onClose={close} />)}
    </>
  );
}

/** One column an order. The one picked is explained below; the next one opens what it will probably hold. */
function OrderColumns({ orders, account, selectedId, onSelect }: { orders: OrderMargin[]; account: AccountHealth; selectedId: string; onSelect: (id: string) => void }) {
  const largest = Math.max(...orders.map((o) => o.revenue), account.averageOrder);
  const height = (amount: number) => ({ height: `${(amount / largest) * 100}%` });
  const stopped = account.state === "quiet";
  return (
    <div className="order-columns">
      {orders.map((o, n) => (
        <button key={o.id} aria-pressed={o.id === selectedId} aria-label={`Order of ${shortDate(o.on)}: ${usd(o.revenue)}`} onClick={() => onSelect(o.id)}>
          <span><i style={height(o.revenue)}>{o.id === selectedId && <em className="week-tip">{usd(o.revenue)}</em>}</i></span>
          <small>{(n === 0 || o.id === selectedId) && shortDate(o.on)}</small>
        </button>
      ))}
      {!stopped && (
        <button aria-pressed={selectedId === NEXT} aria-label="The next order" onClick={() => onSelect(NEXT)}>
          <span><i className={account.state === "on time" ? "expected" : "missed"} style={height(account.averageOrder)} /></span>
          <small>Next</small>
        </button>
      )}
      {stopped && account.expected.map((on, n) => (
        <div key={on} title={`Did not come ${shortDate(on)}`}>
          <span><i className="missed" style={height(account.averageOrder)} /></span>
          <small>{n === account.expected.length - 1 && "Missed"}</small>
        </div>
      ))}
    </div>
  );
}

function OrderLines({ order, floor }: { order: OrderMargin; floor: number }) {
  const { cause } = order;
  return (
    <section className="card detail">
      <header className="card-head"><h2>Order of {shortDate(order.on)}</h2><span>{usd(order.revenue)}, {percent(order.marginShare ?? 0)} margin</span></header>
      {cause && (
        <p className="cause">
          Below the {percent(floor)} floor. {product(cause.sku).name} at {usd(cause.casePrice)} a case lowers it the most.
          {cause.aboveList ? " Raising that one price is not enough." : ` ${usd(cause.priceNeeded, true)} would bring the order back to the floor.`}
        </p>
      )}
      <table className="table">
        <thead><tr><th>Item</th><th className="num">Cases</th><th className="num">Case price</th><th className="num">Margin</th></tr></thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.sku}>
              <td>{product(l.sku).name}</td>
              <td className="num">{l.qty}</td>
              <td className="num">{usd(l.casePrice)}</td>
              <td className={l.belowFloor ? "num bad" : "num"}>{percent(l.marginShare ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** What the next order will probably hold, from how often each item is bought. */
function NextItems({ desk, account }: { desk: Desk; account: AccountHealth }) {
  return (
    <section className="card detail">
      <header className="card-head"><h2>Likely in the next order</h2></header>
      <ul className="rows">
        {itemsDue(account, account.nextOn, desk.forecasts).map((item) => (
          <li key={item.sku}>
            <span>
              <b>{product(item.sku).name}</b>
              {item.discontinued ? <small className="bad">Discontinued</small> : <small>{item.qtyLow === item.qtyHigh ? `Usually ${item.qty}` : `Usually ${item.qtyLow} to ${item.qtyHigh}`}</small>}
            </span>
            <span>{plural(item.qty, "case")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
