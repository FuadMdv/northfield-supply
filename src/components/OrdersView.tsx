"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { shortDate, usd } from "@/lib/format";
import type { Order } from "@/lib/types";
import { OrderLines } from "./OrderLines";
import { casesIn, plural, STATUS_LABEL, type Session } from "./session";
import { PageHead, sendJson } from "./ui";

/** Every order on the account; the one picked opens beside the list, where an approver can sign it off. */
export function OrdersView({ session }: { session: Session }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/orders")
      .then((r) => r.json())
      .then((list: Order[]) => {
        setOrders(list);
        setSelectedId((list.find((o) => o.status === "waiting") ?? list[0])?.id ?? null);
      });
  }, []);

  if (!orders) return null;

  const selected = orders.find((o) => o.id === selectedId);
  const waiting = orders.filter((o) => o.status === "waiting").length;

  return (
    <div className="full-page">
      <PageHead title="Deliveries" note={waiting ? `${plural(waiting, "order is", "orders are")} waiting for approval.` : `Orders from ${session.customer.name}.`} />
      <div className="deliveries">
        <section className="card">
          <header className="card-head"><h2>Orders</h2></header>
          <ul className="order-list">
            {orders.map((o) => (
              <li key={o.id}>
                <button aria-pressed={o.id === selectedId} onClick={() => setSelectedId(o.id)}>
                  <span>
                    <b>{shortDate(o.placedOn)}</b>
                    <small className={o.status === "waiting" || o.status === "declined" ? "act" : undefined}>{STATUS_LABEL[o.status]}</small>
                  </span>
                  <span>{usd(o.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {selected && (
          <PackingSlip key={selected.id} order={selected} session={session} onDecided={(updated) => setOrders(orders.map((o) => (o.id === updated.id ? updated : o)))} />
        )}
      </div>
    </div>
  );
}

function PackingSlip({ order, session, onDecided }: { order: Order; session: Session; onDecided: (order: Order) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = (id: string) => session.users.find((u) => u.id === id)?.name ?? "";

  async function decide(action: "approve" | "decline") {
    setBusy(true);
    setError(null);
    try {
      onDecided(await sendJson<Order>(`/api/orders/${order.id}`, "PATCH", { action }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card slip">
      <header className="card-head">
        <h2>Order {order.id}</h2>
        <span>
          Placed by {name(order.placedBy)}
          {order.approvedBy && `, ${order.status === "declined" ? "declined" : "approved"} by ${name(order.approvedBy)}`}
        </span>
      </header>
      <p className="lead"><strong>{usd(order.total)}</strong>{plural(casesIn(order), "case")}, {plural(order.lines.length, "item")}</p>
      {order.status === "waiting" && (session.user.role === "approver" ? (
        <div className="actions">
          <button className="button button-main" disabled={busy} onClick={() => decide("approve")}><Check className="icon" />Approve and send</button>
          <button className="button" disabled={busy} onClick={() => decide("decline")}><X className="icon" />Decline</button>
        </div>
      ) : <p className="act">Waiting for {session.users.find((u) => u.role === "approver")?.name} to approve.</p>)}
      {error && <p className="error" role="alert">{error}</p>}
      <OrderLines order={order} />
    </section>
  );
}
