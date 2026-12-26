"use client";

import { useState } from "react";
import { CalendarClock, Check, ChevronDown, Copy, PackageX, ShoppingCart, Truck } from "lucide-react";
import { product } from "@/lib/catalog";
import { shortDate, usd } from "@/lib/format";
import type { StockLine, Supplier } from "@/lib/purchasing";
import type { User } from "@/lib/types";
import type { Cases } from "@/lib/work";
import { CategoryIcon } from "../CategoryIcon";
import { plural } from "../session";
import { Figure, PageHead, Stepper } from "../ui";
import { useStaffData } from "./useStaffData";

type SupplierOrder = Pick<Supplier, "id" | "name" | "leadDays" | "minimum"> & { ordered?: Cases };
type Purchasing = { asOf: string; items: StockLine[]; suppliers: SupplierOrder[] };

const FIRST_ROWS = 7;
/** The bar is full at a month of stock. */
const FULL_BAR_DAYS = 30;

const total = (cases: Cases) => Object.values(cases).reduce((a, b) => a + b, 0);

/** What runs out first, and today's order to each supplier. */
export function PurchasingView({ user }: { user: User }) {
  const { data, error, busy, change } = useStaffData<Purchasing>("/api/purchasing");
  const [supplierId, setSupplierId] = useState<string | null>(null);
  // Cases the owner changed, by SKU; everything else stays as suggested.
  const [changed, setChanged] = useState<Cases>({});
  const [showAll, setShowAll] = useState(false);
  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p className="quiet">Counting the stock…</p>;

  const { items, suppliers, asOf } = data;
  const linesOf = (s: SupplierOrder) =>
    s.ordered ? items.filter((i) => s.ordered![i.sku]).map((i) => ({ ...i, cases: s.ordered![i.sku] })) : items.filter((i) => i.suggested > 0 && i.supplierId === s.id).map((i) => ({ ...i, cases: changed[i.sku] ?? i.suggested }));
  const costOf = (s: SupplierOrder) => linesOf(s).reduce((sum, l) => sum + l.cases * l.caseCost, 0);

  const open = suppliers.filter((s) => !s.ordered && linesOf(s).length > 0);
  const supplier = suppliers.find((s) => s.id === supplierId) ?? open[0] ?? suppliers[0];
  const soldOut = items.filter((i) => i.onHand === 0);
  const coming = items.filter((i) => i.onTheWay);
  const next = coming.toSorted((a, b) => a.onTheWay!.on.localeCompare(b.onTheWay!.on))[0];

  return (
    <div className="full-page">
      <PageHead title="Purchasing" note="Days left at the pace customers bought in the last eight weeks." />
      <div className="figures">
        <Figure icon={ShoppingCart} label="To order today" value={usd(open.reduce((sum, s) => sum + costOf(s), 0))}>{open.length ? `From ${plural(open.length, "supplier")}` : "All orders are approved"}</Figure>
        <Figure icon={PackageX} label="Sold out" value={plural(soldOut.length, "item")}>{soldOut.map((i) => product(i.sku).name).join(", ") || "Everything is on the shelf"}</Figure>
        <Figure icon={Truck} label="On the way" value={plural(coming.reduce((sum, i) => sum + i.onTheWay!.cases, 0), "case")}>{next ? `First on ${shortDate(next.onTheWay!.on)}` : "Nothing ordered"}</Figure>
      </div>

      <div className="split">
        <section className="card">
          <header className="card-head"><CalendarClock className="icon" /><h2>What runs out first</h2>
            <button className="link" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${items.length}`}</button>
          </header>
          <table className="table stock">
            <thead><tr><th>Item</th><th>Days left</th><th className="num">Next delivery</th></tr></thead>
            <tbody>
              {(showAll ? items : items.slice(0, FIRST_ROWS)).map((i) => {
                const lead = suppliers.find((s) => s.id === i.supplierId)!.leadDays;
                return (
                  <tr key={i.sku}>
                    <td><div className="stock-item"><span className="item-icon"><CategoryIcon category={product(i.sku).category} /></span><span>{product(i.sku).name}<small>{plural(i.onHand, "case")}, {Math.max(1, Math.round(i.perWeek))} a week</small></span></div></td>
                    <td><div className="days"><b className={i.daysLeft < lead ? "bad" : undefined}>{i.daysLeft === 0 ? "None" : i.daysLeft}</b><span><i className={i.daysLeft < lead ? "low" : undefined} style={{ width: `${Math.min(1, i.daysLeft / FULL_BAR_DAYS) * 100}%` }} /></span></div></td>
                    <td className="num">{i.onTheWay ? <>{shortDate(i.onTheWay.on)}<small>{plural(i.onTheWay.cases, "case")}</small></> : i.suggested > 0 ? <span className="act">Order today</span> : <span className="quiet">Can wait</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <SupplierCard
          key={supplier.id}
          supplier={supplier}
          suppliers={suppliers}
          lines={linesOf(supplier)}
          cost={costOf(supplier)}
          asOf={asOf}
          canApprove={user.role === "owner"}
          busy={busy}
          error={error}
          onPick={setSupplierId}
          onQty={(sku, qty) => setChanged({ ...changed, [sku]: Math.max(0, qty) })}
          onApprove={(cases) => { setSupplierId(supplier.id); void change({ supplierId: supplier.id, cases }); }}
        />
      </div>
    </div>
  );
}

type SupplierCardProps = {
  supplier: SupplierOrder;
  suppliers: SupplierOrder[];
  lines: (StockLine & { cases: number })[];
  cost: number;
  asOf: string;
  canApprove: boolean;
  busy: boolean;
  error: string | null;
  onPick: (id: string) => void;
  onQty: (sku: string, qty: number) => void;
  onApprove: (cases: Cases) => void;
};

function SupplierCard({ supplier, suppliers, lines, cost, asOf, canApprove, busy, error, onPick, onQty, onApprove }: SupplierCardProps) {
  const [copied, setCopied] = useState(false);
  const cases: Cases = Object.fromEntries(lines.filter((l) => l.cases > 0).map((l) => [l.sku, l.cases]));
  const arrives = shortDate(new Date(Date.parse(asOf) + supplier.leadDays * 86_400_000).toISOString().slice(0, 10));
  const text = [`Order from Northfield Supply, ${shortDate(asOf)}`, ...Object.entries(cases).map(([sku, qty]) => `${sku}  ${product(sku).name}: ${plural(qty, "case")}`)].join("\n");

  return (
    <section className="card supplier">
      <label className="supplier-pick">
        <span>Order from</span>
        <span className="select"><select value={supplier.id} onChange={(e) => onPick(e.target.value)}>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.ordered ? ", ordered" : ""}</option>)}
        </select><ChevronDown className="icon" /></span>
      </label>
      <p className="lead"><strong>{usd(cost)}</strong>{plural(total(cases), "case")}</p>
      <ul className="rows">
        {lines.map((l) => (
          <li key={l.sku}>
            <span><b>{product(l.sku).name}</b><small>{usd(l.cases * l.caseCost)}</small></span>
            {supplier.ordered || !canApprove ? <span>{plural(l.cases, "case")}</span> : <Stepper qty={l.cases} name={product(l.sku).name} step={5} onQty={(qty) => onQty(l.sku, qty)} />}
          </li>
        ))}
      </ul>
      <div className="card-end">
        {error && <p className="error" role="alert">{error}</p>}
        {supplier.ordered ? (
          <>
            <p className="done"><Check className="icon" />Approved. Arrives {arrives}.</p>
            <button className="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>{copied ? <Check className="icon" /> : <Copy className="icon" />}{copied ? "Copied" : "Copy for the supplier"}</button>
          </>
        ) : (
          <>
            <p className={cost < supplier.minimum ? "act" : "quiet"}>{cost < supplier.minimum ? `They take orders from ${usd(supplier.minimum)}.` : `Arrives ${arrives} if ordered today.`}</p>
            {canApprove
              ? <button className="button button-main" disabled={busy || cost < supplier.minimum} onClick={() => onApprove(cases)}><Check className="icon" />Approve the order</button>
              : <p className="quiet">The owner approves orders to suppliers.</p>}
          </>
        )}
      </div>
    </section>
  );
}
