"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, ClipboardList, Package, Tag, Truck } from "lucide-react";
import { isStaff } from "@/lib/access";
import type { ReorderForecast } from "@/lib/forecast";
import { shortDate, signedUsd } from "@/lib/format";
import type { RebuiltLine } from "@/lib/reorder";
import type { Order } from "@/lib/types";
import { fridayFromDraft, fridayFromOrder, itemWeeks, type ItemWeeks } from "@/lib/weeks";
import { casesIn, casesPriced, isPlaced, plural, type Answer, type Preview, type Session, type View } from "../session";
import { Figure, PageHead } from "../ui";
import { FridayCard } from "./FridayCard";
import { historyOf, type Week } from "./history";
import { ItemPanel } from "./ItemPanel";
import { SpendingCard } from "./SpendingCard";

const PRICED_WEEKS = 4;

type OverviewProps = { session: Session; last: Order | null; preview: Preview | null; onQty: (sku: string, qty: number) => void; onChoose: (sku: string, choice: string, answer: Answer) => void; go: (view: View) => void };

/** The buyer's first screen: what Friday's order costs, what is in it, and what still needs an answer. */
export function OverviewView({ session, last, preview, onQty, onChoose, go }: OverviewProps) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [weeks, setWeeks] = useState<Week[] | null>(null);
  const [forecasts, setForecasts] = useState<ReorderForecast[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const { customer, user } = session;
  useEffect(() => {
    fetch("/api/orders").then((r) => r.json()).then(setOrders);
    fetch("/api/spending").then((r) => r.json()).then(setWeeks);
    // Staff get every account they manage, so only the one that is open is kept.
    fetch("/api/forecast").then((r) => r.json()).then((data: { forecasts: ReorderForecast[] }) => setForecasts(data.forecasts.filter((f) => f.customerId === customer.id)));
  }, [customer.id]);

  if (!orders || !weeks || !forecasts || !preview) return <p className="quiet">Checking today&apos;s prices and stock…</p>;

  const { rebuilt } = preview;
  const placed = isPlaced(last) ? last : null;
  const total = placed?.total ?? rebuilt.total;
  const cases = placed ? casesIn(placed) : casesPriced(rebuilt.lines);
  const prices = priceChanges(placed, orders, rebuilt.lines);

  const priced = orders.filter((o) => o.status === "delivered").slice(0, PRICED_WEEKS).toReversed();
  const items = itemWeeks(priced, placed ? fridayFromOrder(placed, priced[priced.length - 1], rebuilt.lines) : fridayFromDraft(rebuilt.lines));
  const pastWeeks = weeks.filter((w) => w.on !== placed?.placedOn);
  const late = items.filter(({ friday }) => friday && friday.late > 0);
  const readOnly = isStaff(user) || placed !== null;
  const item = items.find((i) => i.sku === picked);

  return (
    <div className="full-page">
      <PageHead title={`Welcome back, ${user.name.split(" ")[0]}`} note={`${customer.name}. Next delivery is on Friday.`}>
        <button className="button button-main" onClick={() => go(placed ? "orders" : "reorder")}>
          {placed ? <ClipboardList className="icon" /> : <CalendarCheck className="icon" />}
          {placed ? "See the order" : "Open Friday's order"}
        </button>
      </PageHead>

      <div className="home-grid overview-grid">
        <Figure icon={Package} label="Cases for Friday" value={String(cases)}>{plural(items.filter(({ friday }) => friday && !friday.needsChoice).length, "item")}</Figure>
        <Figure icon={Tag} label="Price changes" value={prices.effect ? signedUsd(prices.effect) : "None"}>{priceWords(prices)}</Figure>
        <Figure icon={Truck} label="Not coming Friday" value={late.length ? plural(late.reduce((sum, { friday }) => sum + friday!.late, 0), "case") : "None"}>{lateWords(late)}</Figure>
        <SpendingCard items={items} weeks={pastWeeks} forecasts={forecasts} friday={total} onItem={setPicked} />
        <FridayCard
          items={items}
          placed={placed}
          total={total}
          limit={user.orderLimit}
          approver={session.users.find((u) => u.role === "approver")?.name}
          readOnly={readOnly}
          onUse={(sku, { product }) => onChoose(sku, product.sku, { discontinuedSku: sku, offeredSku: product.sku, accepted: true })}
          onItem={setPicked}
          go={go}
        />
      </div>
      {item && <ItemPanel item={item} weeks={pastWeeks} history={historyOf(forecasts, item.sku)} readOnly={readOnly} onQty={onQty} go={go} onClose={() => setPicked(null)} />}
    </div>
  );
}

type PriceChanges = { effect: number; up: number; down: number };

function priceWords({ up, down }: PriceChanges) {
  if (!up && !down) return "Same prices as last time";
  return [up && `${up} up`, down && `${down} down`].filter(Boolean).join(", ") + " since last time";
}

function lateWords(late: ItemWeeks[]) {
  if (!late.length) return "Everything is in stock";
  if (late.length > 1) return `From ${late.length} items`;
  const [{ product, friday }] = late;
  return `${product.name}${friday!.restockOn ? `, back ${shortDate(friday!.restockOn)}` : ""}`;
}

/** What price changes since the last order do to this one. Replaced items are not a price change. */
function priceChanges(placed: Order | null, orders: Order[], lines: RebuiltLine[]): PriceChanges {
  const before = orders.find((o) => o.id !== placed?.id);
  const changes = placed
    ? placed.lines.flatMap((l) => {
        const old = before?.lines.find((b) => b.sku === l.sku);
        return old ? [{ qty: l.qty, by: l.casePrice - old.casePrice }] : [];
      })
    : lines.filter((l) => !l.replaces && !l.needsChoice && l.lastPrice !== undefined).map((l) => ({ qty: l.qty, by: l.priceChange }));
  return {
    effect: changes.reduce((sum, c) => sum + c.by * c.qty, 0),
    up: changes.filter((c) => c.by > 0).length,
    down: changes.filter((c) => c.by < 0).length,
  };
}
