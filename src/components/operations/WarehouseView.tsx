"use client";

import { useState } from "react";
import { Check, ClipboardList, LockOpen, PackageCheck, PackageX, Truck } from "lucide-react";
import { product } from "@/lib/catalog";
import { shortDate, usd } from "@/lib/format";
import type { User } from "@/lib/types";
import type { TruckLine, TruckOrder } from "@/lib/warehouse";
import type { Cases } from "@/lib/work";
import { customerName, plural, type View } from "../session";
import { Figure, PageHead, Stepper } from "../ui";
import { useStaffData } from "./useStaffData";

type Warehouse = { asOf: string; orders: TruckOrder[] };
type Step = { step: "pack"; orderId: string; cases: Cases } | { step: "release" | "deliver"; orderId: string };

const STATUS: Record<TruckOrder["status"], string> = { held: "On hold", "to pack": "To pack", packed: "On the truck", delivered: "Delivered" };

const sum = (lines: TruckLine[], pick: (l: TruckLine) => number) => lines.reduce((total, l) => total + pick(l), 0);
/** Cases that will not be on the truck: not on the shelf, or left out by the packer. */
const missing = (l: TruckLine) => l.ordered - (l.packed ?? l.available);

/** Friday's truck: every order on it, and the one being packed. */
export function WarehouseView({ user, go }: { user: User; go: (view: View) => void }) {
  const { data, error, busy, change } = useStaffData<Warehouse>("/api/warehouse");
  const [pickedId, setPickedId] = useState<string | null>(null);
  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p className="quiet">Loading the truck list…</p>;

  const { orders } = data;
  const order = orders.find((o) => o.id === pickedId) ?? orders.find((o) => o.status === "to pack") ?? orders[0];
  const lines = orders.flatMap((o) => o.lines);
  const onTruck = sum(lines, (l) => l.packed ?? 0);
  const toPack = orders.filter((o) => o.status === "to pack");
  const held = orders.filter((o) => o.status === "held").length;
  const short = lines.filter((l) => missing(l) > 0);

  return (
    <div className="full-page">
      <PageHead title="Warehouse" note={`${plural(orders.length, "order")} for Friday's truck${held ? `, ${held} on hold` : ""}.`} />
      <div className="figures">
        <Figure icon={ClipboardList} label="To pack" value={plural(toPack.length, "order")}>{plural(sum(toPack.flatMap((o) => o.lines), (l) => l.available), "case")} on the shelf</Figure>
        <Figure icon={Truck} label="On the truck" value={plural(onTruck, "case")}>of {sum(lines, (l) => l.ordered)} ordered</Figure>
        <Figure icon={PackageX} label="Missing" value={short.length ? plural(sum(short, missing), "case") : "None"}>{short.length === 1 ? product(short[0].sku).name : short.length ? `From ${short.length} items` : "Every order is complete"}</Figure>
      </div>
      <div className="deliveries">
        <section className="card">
          <header className="card-head"><h2>Orders</h2></header>
          <ul className="order-list">
            {orders.map((o) => (
              <li key={o.id}>
                <button aria-pressed={o === order} onClick={() => setPickedId(o.id)}>
                  <span><b>{customerName(o.customerId)}</b><small className={o.status === "held" ? "bad" : undefined}>{STATUS[o.status]}</small></span>
                  <span>{plural(sum(o.lines, (l) => l.ordered), "case")}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {/* The key starts the count afresh for each order. */}
        <PackingList key={order.id} order={order} user={user} busy={busy} error={error} go={go} onStep={(step) => { setPickedId(order.id); void change(step); }} />
      </div>
    </div>
  );
}

type PackingListProps = { order: TruckOrder; user: User; busy: boolean; error: string | null; go: (view: View) => void; onStep: (step: Step) => void };

function PackingList({ order, user, busy, error, go, onStep }: PackingListProps) {
  const [cases, setCases] = useState<Cases>(() => Object.fromEntries(order.lines.map((l) => [l.sku, l.available])));
  const packing = order.status === "to pack";
  const count = packing ? Object.values(cases).reduce((a, b) => a + b, 0) : sum(order.lines, (l) => l.packed ?? l.ordered);

  return (
    <section className="card slip">
      <header className="card-head"><h2>{customerName(order.customerId)}</h2><span>Ordered {shortDate(order.placedOn)}</span></header>
      <p className="lead"><strong>{plural(count, "case")}</strong>{plural(order.lines.length, "item")}</p>

      {order.status === "held" && (
        <div className="notice">
          <p>With this order they would owe {usd(order.overLimitBy!)} more than their limit.</p>
          <div className="actions">
            <button className="button" onClick={() => go("payments")}>See what they owe</button>
            {user.role === "owner" && <button className="button" disabled={busy} onClick={() => onStep({ step: "release", orderId: order.id })}><LockOpen className="icon" />Release it anyway</button>}
          </div>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <table className="table packing">
        <thead><tr><th>Item</th><th className="num">Ordered</th><th className="num">{order.status === "held" ? "On the shelf" : "On the truck"}</th></tr></thead>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.sku}>
              <td>{product(l.sku).name}<ShortNote line={l} /></td>
              <td className="num">{l.ordered}</td>
              <td className="num">
                {packing
                  ? <Stepper qty={cases[l.sku]} name={product(l.sku).name} onQty={(qty) => setCases({ ...cases, [l.sku]: Math.min(l.available, Math.max(0, qty)) })} />
                  : <b>{l.packed ?? l.available}</b>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {packing && <button className="button button-main wide" disabled={busy || count === 0} onClick={() => onStep({ step: "pack", orderId: order.id, cases })}><PackageCheck className="icon" />Put {plural(count, "case")} on the truck</button>}
      {order.status === "packed" && <button className="button button-main wide" disabled={busy} onClick={() => onStep({ step: "deliver", orderId: order.id })}><Check className="icon" />Mark as delivered</button>}
      {order.status === "delivered" && <p className="done"><Check className="icon" />Delivered. <button className="link" onClick={() => go("payments")}>See the invoice</button></p>}
    </section>
  );
}

function ShortNote({ line }: { line: TruckLine }) {
  if (!missing(line)) return null;
  const fromStock = line.available < line.ordered;
  return <small className="act">{missing(line)} missing{fromStock && line.restockOn ? `, back ${shortDate(line.restockOn)}` : ""}</small>;
}
