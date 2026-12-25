"use client";

import { ArrowLeftRight } from "lucide-react";
import { packLabel } from "@/lib/catalog";
import type { ReorderForecast } from "@/lib/forecast";
import { shortDate, signedUsd, usd } from "@/lib/format";
import type { FridayLine, ItemWeeks } from "@/lib/weeks";
import { plural, type View } from "../session";
import { Drawer, Stepper } from "../ui";
import { casesOn, type Week } from "./history";

type ItemPanelProps = { item: ItemWeeks; weeks: Week[]; history?: ReorderForecast; readOnly: boolean; onQty: (sku: string, qty: number) => void; go: (view: View) => void; onClose: () => void };

/** The item picked from the list: its cases this Friday, its price, and what to decide. */
export function ItemPanel({ item, weeks, history, readOnly, onQty, go, onClose }: ItemPanelProps) {
  const { sku, friday } = item;
  const shown = friday?.standIn ?? item.product;
  const known = item.past.flatMap((p) => p?.price ?? []);
  const lastPrice = known[known.length - 1];
  const change = friday && !friday.needsChoice && !friday.standIn && lastPrice !== undefined ? friday.price - lastPrice : 0;
  const price = friday && !friday.needsChoice ? friday.price : lastPrice;
  const canChange = !readOnly && !friday?.needsChoice && !(item.product.discontinued && !friday);

  return (
    <Drawer
      title={shown.name}
      note={packLabel(shown)}
      onClose={onClose}
      footer={friday?.needsChoice && <button className="button button-main" onClick={() => go("reorder")}><ArrowLeftRight className="icon" />Choose a replacement</button>}
    >
      <div className="item-cases">
        <strong>{friday?.qty ?? 0}</strong>
        <span>{friday?.qty === 1 ? "case" : "cases"} on Friday&apos;s order</span>
      </div>
      {canChange && <Stepper qty={friday?.qty ?? 0} name={shown.name} onQty={(qty) => onQty(sku, qty)} />}

      <ItemColumns weeks={weeks} history={history} friday={friday} />
      <dl className="facts">
        {price !== undefined && <div><dt>{friday?.needsChoice ? "Last case price" : "Case price"}</dt><dd>{usd(price)}{change !== 0 && `, was ${usd(lastPrice)}`}</dd></div>}
        {change !== 0 && <div><dt>Price change</dt><dd className={change < 0 ? "good" : undefined}>{signedUsd(change * friday!.qty)} on this order</dd></div>}
        {friday && friday.late > 0 && <div><dt>Not coming Friday</dt><dd className="act">{plural(friday.late, "case")}, {friday.restockOn ? `back ${shortDate(friday.restockOn)}` : "no date yet"}</dd></div>}
        {friday?.standIn && <div><dt>Instead of</dt><dd>{item.product.name}</dd></div>}
        {friday?.needsChoice && <div><dt>Status</dt><dd className="act">Discontinued</dd></div>}
      </dl>
    </Drawer>
  );
}

/** The same weeks as in the row, large enough to read: past orders, then Friday. */
function ItemColumns({ weeks, history, friday }: { weeks: Week[]; history?: ReorderForecast; friday: FridayLine | null }) {
  const most = Math.max(1, friday?.qty ?? 0, ...weeks.map((w) => casesOn(history, w.on)));
  return (
    <div className="item-columns">
      <span className="bars">
        {weeks.map((w) => <Stroke key={w.on} share={casesOn(history, w.on) / most} title={`${shortDate(w.on)}: ${plural(casesOn(history, w.on), "case")}`} />)}
        <FridayStroke line={friday} most={most} />
      </span>
      <small><span>{weeks[0] && shortDate(weeks[0].on)}</span><span>Friday</span></small>
    </div>
  );
}

function Stroke({ share, title }: { share: number; title: string }) {
  return <i className={share ? undefined : "none"} style={{ height: `${share * 100}%` }} title={title} />;
}

/** Friday's cases in blue; the part that will not arrive stays empty. */
function FridayStroke({ line, most }: { line: FridayLine | null; most: number }) {
  if (!line) return <span className="friday-bar"><i className="none" /></span>;
  const missing = line.needsChoice ? line.qty : line.late;
  const coming = line.qty - missing;
  return (
    <span className="friday-bar">
      {missing > 0 && <i className="not-coming" style={{ height: `${(missing / most) * 100}%` }} />}
      {coming > 0 && <i className="coming" style={{ height: `${(coming / most) * 100}%` }} />}
    </span>
  );
}
