import { useEffect, useState } from "react";
import { ArrowLeftRight, ArrowRight, Check, CircleCheck, ScanText, Truck } from "lucide-react";
import { packLabel } from "@/lib/catalog";
import { shortDate, usd } from "@/lib/format";
import type { Offer } from "@/lib/substitutes";
import type { Order, Product } from "@/lib/types";
import type { ItemWeeks } from "@/lib/weeks";
import { CategoryIcon } from "../CategoryIcon";
import { arrivesOn, loadOffers, withoutStock, type OfferSet } from "../offers";
import { plural, STATUS_LABEL, type View } from "../session";

type FridayCardProps = { items: ItemWeeks[]; placed: Order | null; total: number; limit?: number; approver?: string; readOnly: boolean; onUse: (sku: string, offer: Offer) => void; onItem: (sku: string) => void; go: (view: View) => void };

/** The one thing to settle before the order can go out: a discontinued item first, then one that is short. */
export function FridayCard({ items, placed, total, limit, approver, readOnly, onUse, onItem, go }: FridayCardProps) {
  const gone = items.find(({ friday }) => friday?.needsChoice);
  if (gone) return <Replace key={gone.sku} item={gone} readOnly={readOnly} onUse={(offer) => onUse(gone.sku, offer)} go={go} />;

  const short = items.find(({ friday }) => friday && friday.late > 0);
  return (
    <section className="card win-back">
      <header className="card-head">{short ? <Truck className="icon" /> : <CircleCheck className="icon" />}<h2>{placed ? STATUS_LABEL[placed.status] : "Ready to send"}</h2></header>
      <p className="win-back-name">{short ? `${plural(short.friday!.late, "case")} will come later` : "Nothing is missing"}</p>
      <p>{short ? "The rest of the order arrives on Friday." : "Every item is in stock for Friday."}</p>
      {short && (
        <div className="offer-card">
          <ItemHead product={short.product} />
          <p>{short.friday!.qty - short.friday!.late} of {short.friday!.qty} cases come on Friday{short.friday!.restockOn && `, the rest on ${shortDate(short.friday!.restockOn)}`}.</p>
        </div>
      )}
      <dl>
        <div><dt>Order total</dt><dd>{usd(total)}</dd></div>
        {limit !== undefined && <div><dt>Your limit</dt><dd>{usd(limit)}</dd></div>}
        {!placed && limit !== undefined && total > limit && <div><dt>Goes first to</dt><dd>{approver ?? "an approver"}</dd></div>}
      </dl>
      <div className="friday-actions">
        <button className="button button-main" onClick={() => go(placed ? "orders" : "reorder")}>{placed ? "See the order" : "Check and send"}<ArrowRight className="icon" /></button>
        {short && <button className="button" onClick={() => onItem(short.sku)}>See this item</button>}
      </div>
    </section>
  );
}

function ItemHead({ product }: { product: Product }) {
  return (
    <header>
      <span className="item-icon"><CategoryIcon category={product.category} /></span>
      <div><b>{product.name}</b><small>{packLabel(product)}</small></div>
    </header>
  );
}

/** A discontinued item with the best replacement, ready to accept. */
function Replace({ item, readOnly, onUse, go }: { item: ItemWeeks; readOnly: boolean; onUse: (offer: Offer) => void; go: (view: View) => void }) {
  const [set, setSet] = useState<OfferSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadOffers(item.sku).then(setSet).catch((e: Error) => setError(e.message));
  }, [item.sku]);

  const best = set?.offers[0];
  const lastPrice = item.past.findLast((order) => order)?.price;
  const qty = item.friday!.qty;

  return (
    <section className="card win-back">
      <header className="card-head"><ArrowLeftRight className="icon" /><h2>Choose a replacement</h2></header>
      <p className="win-back-name">{item.product.name}</p>
      <p>Discontinued. The order can go out once you pick another one.</p>

      {error && <p className="error" role="alert">{error}</p>}
      {!set && !error && <p className="quiet">Checking compatible products…</p>}
      {set && !best && <p>Nothing compatible. Ask your rep or leave it out.</p>}
      {best && (
        <>
          <div className="offer-card">
            <ItemHead product={best.product} />
            <p>{withoutStock(best.reason)}.</p>
            {best.reasonBy === "ai" && <small><ScanText className="icon" />Picked by Claude{set?.example && ", saved example"}</small>}
          </div>
          <dl>
            <div><dt>Case price</dt><dd>{usd(best.price)}{lastPrice !== undefined && lastPrice !== best.price && `, was ${usd(lastPrice)}`}</dd></div>
            <div><dt>{plural(qty, "case")}</dt><dd>{usd(best.price * qty)}</dd></div>
            <div><dt>Delivery</dt><dd>{arrivesOn(best, qty)}</dd></div>
          </dl>
        </>
      )}
      <div className="friday-actions">
        {best && !readOnly && <button className="button button-main" onClick={() => onUse(best)}><Check className="icon" />Use this one</button>}
        <button className="button" onClick={() => go("reorder")}><ArrowLeftRight className="icon" />Other choices</button>
      </div>
    </section>
  );
}
