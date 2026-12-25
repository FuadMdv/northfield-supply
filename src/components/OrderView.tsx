"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, ClipboardList, History, MessageSquareText, Plus, Send, ScanText, X } from "lucide-react";
import { isStaff } from "@/lib/access";
import { shortDate, usd } from "@/lib/format";
import { draftFrom, type Choices, type DraftLine, type RebuiltLine } from "@/lib/reorder";
import type { Offer } from "@/lib/substitutes";
import type { Order } from "@/lib/types";
import { arrivesOn, loadOffers, withoutStock, type OfferSet } from "./offers";
import { PasteOrder } from "./PasteOrder";
import { casesIn, isPlaced, plural, type Answer, type Preview, type Session, type View } from "./session";
import { casesLate } from "@/lib/weeks";
import { OrderLines } from "./OrderLines";
import { AiCost, Drawer, PageHead, sendJson, Stepper, ShareBar } from "./ui";

type Choose = (sku: string, choice: string | null | undefined, answer?: Answer) => void;
type Props = {
  session: Session;
  last: Order | null;
  preview: Preview | null;
  draft: DraftLine[];
  choices: Choices;
  answers: Answer[];
  onDraft: (draft: DraftLine[]) => void;
  onResetDraft: (draft: DraftLine[]) => void;
  onQty: (sku: string, qty: number) => void;
  onChoose: Choose;
  onSent: () => void;
  go: (view: View) => void;
};

/** This Friday's order: the last one rebuilt at today's prices and stock, with replacements chosen in place. */
export function OrderView({ session, last, preview, draft, choices, answers, onDraft, onResetDraft, onQty, onChoose, onSent, go }: Props) {
  const [offers, setOffers] = useState<Record<string, OfferSet>>({});
  const [pasting, setPasting] = useState(false);
  // An order sent this week is shown as sent; "Start another order" opens a fresh cart from it.
  const [startAnother, setStartAnother] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The discontinued item whose replacements are open in the side panel.
  const [replacing, setReplacing] = useState<string | null>(null);

  // Fetch ranked replacements once per discontinued item.
  const open = preview?.rebuilt.lines.filter((l) => l.needsChoice).map((l) => l.sku) ?? [];
  useEffect(() => {
    for (const sku of open) {
      if (offers[sku]) continue;
      loadOffers(sku)
        .then((set) => setOffers((all) => ({ ...all, [sku]: set })))
        .catch((e: Error) => setError(e.message));
    }
  }, [open.join(), offers]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await sendJson<Order>("/api/orders", "POST", { draft, choices, decisions: answers });
      setStartAnother(false);
      onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const { user, users } = session;
  const readOnly = isStaff(user);
  const approver = users.find((u) => u.role === "approver");

  if (isPlaced(last) && !startAnother)
    return (
      <PlacedOrder order={last} preview={preview} approver={approver?.name}>
        <button className="button" onClick={() => go("orders")}><ClipboardList className="icon" />See all orders</button>
        {!readOnly && <button className="button" onClick={() => setStartAnother(true)}><Plus className="icon" />Start another order</button>}
      </PlacedOrder>
    );

  const lines = preview?.rebuilt.lines ?? [];
  // Items that need a decision are asked about above the table, one at a time.
  const undecided = lines.filter((l) => l.needsChoice);
  const decided = lines.filter((l) => !l.needsChoice);
  const changed = !readOnly && last !== null && (Object.keys(choices).length > 0 || JSON.stringify(draft) !== JSON.stringify(draftFrom(last)));
  const replaced = lines.find((l) => l.sku === replacing && l.needsChoice);

  function choose(sku: string, choice: string | null, offer?: Offer) {
    onChoose(sku, choice, offer && { discontinuedSku: sku, offeredSku: offer.product.sku, accepted: choice !== null });
    setReplacing(null);
  }

  return (
    <>
      <PageHead title="Friday's order" note={last ? `Your ${shortDate(last.placedOn)} order at today's prices and stock.` : "Add items from the catalog to start your order."}>
        {changed && <button className="button" onClick={() => onResetDraft(draftFrom(last))}><History className="icon" />Reset</button>}
        {!readOnly && last && <button className="button" onClick={() => setPasting(true)}><MessageSquareText className="icon" />Paste a text order</button>}
      </PageHead>

      {!preview ? <p className="quiet">Checking today&apos;s prices and stock…</p> : (
        <div className="order-grid">
          <div>
            {undecided[0] && (
              <Decision line={undecided[0]} left={undecided.length} set={offers[undecided[0].sku]} readOnly={readOnly} onQty={onQty} onUse={(offer) => choose(undecided[0].sku, offer.product.sku, offer)} onSeeAll={() => setReplacing(undecided[0].sku)} />
            )}
            <section className="card">
              <header className="card-head">
                <h2>{undecided.length ? `The other ${plural(decided.length, "item")}` : plural(decided.length, "item")}</h2>
                {!readOnly && <button className="link" onClick={() => go("catalog")}>Add items</button>}
              </header>
              <table className="table order-table">
                <thead>
                  <tr><th>Item</th><th>Cases</th><th className="num">Case price</th><th className="num">Total</th></tr>
                </thead>
                <tbody>
                  {decided.map((line) => (
                    <OrderLine key={line.replaces?.sku ?? line.sku} line={line} readOnly={readOnly} onQty={onQty} onUndo={(sku) => onChoose(sku, undefined)} />
                  ))}
                  {preview.rebuilt.dropped.map((p) => (
                    <tr key={p.sku}>
                      <td><s>{p.name}</s><small>Discontinued, left out</small></td>
                      <td colSpan={3} className="num">{!readOnly && <button className="link" onClick={() => onChoose(p.sku, undefined)}>Put it back</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
          <OrderSummary preview={preview} limit={user.orderLimit} approver={approver?.name} readOnly={readOnly} busy={busy} error={error} onSend={send} />
        </div>
      )}

      {replaced && <Replacement line={replaced} set={offers[replaced.sku]} readOnly={readOnly} onChoose={choose} onClose={() => setReplacing(null)} />}
      {pasting && <PasteOrder onClose={() => setPasting(false)} onUse={(next) => { onDraft(next); setPasting(false); }} />}
    </>
  );
}

type DecisionProps = { line: RebuiltLine; left: number; set?: OfferSet; readOnly: boolean; onQty: (sku: string, qty: number) => void; onUse: (offer: Offer) => void; onSeeAll: () => void };

/** A discontinued item, with the replacement ranked first ready to accept. */
function Decision({ line, left, set, readOnly, onQty, onUse, onSeeAll }: DecisionProps) {
  const best = set?.offers[0];
  return (
    <section className="card decision">
      <header className="card-head">
        <ScanText className="icon" />
        <h2>{line.product.name} are discontinued</h2>
        {left > 1 && <span>{left} to decide</span>}
      </header>
      {!set && <p>Checking compatible products…</p>}
      {set && !best && <p>No compatible items. Ask your rep or leave it out.</p>}
      {best && (
        <div className="decision-offer">
          <div>
            <h3>{best.product.name}</h3>
            <p>{withoutStock(best.reason)}.{best.reasonBy === "ai" && ` Picked by Claude${set.example ? ", saved example" : ""}.`}</p>
          </div>
          <p><strong>{usd(best.price)}</strong><small>{arrivesOn(best, line.qty)}</small></p>
        </div>
      )}
      <footer>
        {!readOnly && best && <button className="button button-main" onClick={() => onUse(best)}><Check className="icon" />Use this one</button>}
        <button className="button" onClick={onSeeAll}><ArrowLeftRight className="icon" />{readOnly ? "See replacements" : "Other choices"}</button>
        {readOnly ? <span>{plural(line.qty, "case")}</span> : <span>Cases <Stepper qty={line.qty} name={line.product.name} onQty={(qty) => onQty(line.sku, qty)} /></span>}
      </footer>
    </section>
  );
}

type OrderLineProps = { line: RebuiltLine; readOnly: boolean; onQty: (sku: string, qty: number) => void; onUndo: (sku: string) => void };

function OrderLine({ line, readOnly, onQty, onUndo }: OrderLineProps) {
  const draftSku = line.replaces?.sku ?? line.sku; // the draft keeps the old SKU; the choice maps it
  const priceMoved = line.priceChange !== 0 && !line.replaces && line.lastPrice !== undefined;

  return (
    <tr>
      <td>
        <b>{line.product.name}</b>
        {line.replaces && <small>Replacement {!readOnly && <button className="link" onClick={() => onUndo(draftSku)}>Change</button>}</small>}
        {line.backordered > 0 && <small className="act">{arrives(line)}</small>}
      </td>
      <td>{readOnly ? line.qty : <Stepper qty={line.qty} name={line.product.name} onQty={(qty) => onQty(draftSku, qty)} />}</td>
      <td className="num">
        {usd(line.price)}
        {priceMoved && <small className={line.priceChange < 0 ? "good" : undefined}>was {usd(line.lastPrice!)}</small>}
      </td>
      <td className="num"><b>{usd(line.total)}</b></td>
    </tr>
  );
}

/** When the cases that are not in stock will come. */
function arrives({ shipsNow, backordered, restockOn }: RebuiltLine) {
  const rest = restockOn ? shortDate(restockOn) : "later";
  return shipsNow > 0 ? `${shipsNow} Friday, ${backordered} ${rest}` : rest;
}

type ReplacementProps = { line: RebuiltLine; set?: OfferSet; readOnly: boolean; onChoose: (sku: string, choice: string | null, offer?: Offer) => void; onClose: () => void };

/** What can come instead of a discontinued item, best match first. */
function Replacement({ line, set, readOnly, onChoose, onClose }: ReplacementProps) {
  return (
    <Drawer
      title="Choose a replacement"
      note={`${line.product.name} is discontinued. You order ${plural(line.qty, "case")}.`}
      onClose={onClose}
      footer={!readOnly && <button className="button" onClick={() => onChoose(line.sku, null, set?.offers[0])}><X className="icon" />Leave it out this time</button>}
    >
      {!set && <p className="quiet">Checking compatible products…</p>}
      {set?.offers.length === 0 && <p>No compatible items. Ask your rep or leave it out.</p>}
      <ul className="offers">
        {set?.offers.map((offer, rank) => (
          <li key={offer.product.sku}>
            <h3>{offer.product.name}</h3>
            <p>{withoutStock(offer.reason)}</p>
            <dl className="facts">
              <div><dt>Case price</dt><dd>{usd(offer.price)}</dd></div>
              <div><dt>Delivery</dt><dd className={offer.stock.onHand < line.qty ? "act" : undefined}>{arrivesOn(offer, line.qty)}</dd></div>
            </dl>
            {!readOnly && <button className={rank === 0 ? "button button-main" : "button"} onClick={() => onChoose(line.sku, offer.product.sku, offer)} aria-label={`Use ${offer.product.name}`}><Check className="icon" />Use this one</button>}
          </li>
        ))}
      </ul>
      {set?.usage && <AiCost usage={set.usage} />}
    </Drawer>
  );
}

type OrderSummaryProps = { preview: Preview; limit?: number; approver?: string; readOnly: boolean; busy: boolean; error: string | null; onSend: () => void };

function OrderSummary({ preview: { rebuilt, check }, limit, approver = "an approver", readOnly, busy, error, onSend }: OrderSummaryProps) {
  const waiting = rebuilt.openChoices > 0;
  const over = limit === undefined ? 0 : rebuilt.total - limit;

  const note = waiting ? `Choose a replacement for ${plural(rebuilt.openChoices, "item")} first.`
    : !check.ok ? check.reason
    : over > 0 ? `${usd(over)} over your ${usd(limit!)} limit, so ${approver} approves it first.`
    : "Goes straight to the warehouse.";

  return (
    <aside className="card summary" aria-live="polite">
      <h2>{waiting ? "Total so far" : "Total"}</h2>
      <strong className="total">{usd(rebuilt.total)}</strong>
      {limit !== undefined && (
        <>
          <ShareBar share={rebuilt.total / limit} tone={over > 0 ? "lost" : "due"} />
          <p className="quiet">of your {usd(limit)} limit</p>
        </>
      )}
      {!readOnly && (
        <>
          <p className="summary-note">{note}</p>
          <button className="button button-main" disabled={busy || !check.ok} onClick={onSend}>
            <Send className="icon" />{busy ? "Sending…" : check.ok && check.needsApproval ? "Send for approval" : "Send order"}
          </button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </aside>
  );
}

/** After sending: where the order is and what is in it. */
function PlacedOrder({ order, preview, approver = "an approver", children }: { order: Order; preview: Preview | null; approver?: string; children: ReactNode }) {
  const waiting = order.status === "waiting";
  const later = order.lines.reduce((sum, l) => sum + casesLate(l, preview?.rebuilt.lines ?? []), 0);
  const cases = casesIn(order);

  return (
    <>
      <PageHead title="This week's order is in" note={<span role="status">{waiting ? `Waiting for ${approver}. It goes to the warehouse once approved.` : "Sent to the warehouse. It arrives on Friday."}</span>}>{children}</PageHead>
      <section className="card">
        <header className="card-head"><h2>Order {order.id}</h2></header>
        <p className="lead"><strong>{usd(order.total)}</strong>{plural(cases - later, "case")} on Friday{later > 0 && `, ${later} when they are back in stock`}</p>
        <OrderLines order={order} />
      </section>
    </>
  );
}
