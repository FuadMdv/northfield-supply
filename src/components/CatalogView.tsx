"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarCheck, Plus, Search as SearchIcon, X } from "lucide-react";
import type { AiUsage } from "@/lib/ai";
import { bySku, CATALOG, packLabel } from "@/lib/catalog";
import { SAMPLE_REQUESTS, type Hidden, type Match } from "@/lib/catalog-search";
import { shortDate, usd } from "@/lib/format";
import type { DraftLine } from "@/lib/reorder";
import type { Category, Product } from "@/lib/types";
import type { Stock } from "@/lib/erp";
import { plural } from "./session";
import { AiCost, PageHead, Questions, Stepper } from "./ui";

const CATEGORIES: Category[] = ["Disposables", "Food storage", "Gloves", "Cleaning", "Paper"];
// Requests people type in their own words; the recorded ones work without an API key.
const EXAMPLES = [
  { label: "Latex-free gloves", request: SAMPLE_REQUESTS[0] },
  { label: "No-rinse sanitizer", request: SAMPLE_REQUESTS[1] },
  { label: "Steel cleaner", request: "Something to wipe down steel tables" },
];
const CATALOG_ON_SALE = CATALOG.filter((product) => !product.discontinued);

type Reply = { matches: Match[]; hidden: Hidden[]; questions: string[]; dropped: string[]; mode: "ai" | "example" | "hybrid"; usage?: AiUsage };
type Search = { query: string; busy: boolean; reply?: Reply; error?: string };
type Priced = { sku: string; price: number; stock: Stock };
type Row = { product: Product; match?: Match };

type Props = {
  customerName: string;
  /** Facts the customer never wants, e.g. "latex". */
  blocked: string[];
  draft: DraftLine[];
  /** What was typed in the menu search before this screen opened. */
  initialQuery: string;
  readOnly: boolean;
  onQty: (sku: string, qty: number) => void;
  onOpenOrder: () => void;
};

/** Contract prices and live stock. Typing filters by name or SKU; Enter searches by need. */
export function CatalogView({ customerName, blocked, draft, initialQuery, readOnly, onQty, onOpenOrder }: Props) {
  const [prices, setPrices] = useState<Map<string, Priced> | null>(null);
  const [pricesFailed, setPricesFailed] = useState(false);
  const [category, setCategory] = useState<Category | "All">("All");
  const [search, setSearch] = useState<Search>({ query: initialQuery, busy: false });
  const inflight = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/catalog", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Catalog unavailable");
        return response.json() as Promise<Priced[]>;
      })
      .then((items) => setPrices(new Map(items.map((item) => [item.sku, item]))))
      .catch(() => { if (!controller.signal.aborted) setPricesFailed(true); });
    return () => {
      controller.abort();
      inflight.current?.abort();
    };
  }, []);

  function change(query: string) {
    inflight.current?.abort();
    inflight.current = null;
    setSearch({ query, busy: false });
  }

  async function ask(request: string) {
    // A known SKU is already an exact match; Enter must not replace it with semantic suggestions.
    if (bySku.has(request.toUpperCase())) {
      change(request);
      return;
    }
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    setSearch({ query: request, busy: true });
    try {
      const response = await fetch("/api/catalog-search", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ request }), signal: controller.signal,
      });
      const reply: Reply & { error?: string } = await response.json();
      if (!response.ok) throw new Error(reply.error || "Could not complete the search.");
      if (inflight.current === controller) setSearch({ query: request, busy: false, reply });
    } catch (error) {
      if (inflight.current === controller && !controller.signal.aborted) {
        setSearch({ query: request, busy: false, error: error instanceof Error ? error.message : "Could not complete the search." });
      }
    } finally {
      if (inflight.current === controller) inflight.current = null;
    }
  }

  const words = search.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const active = words.length > 0;
  const available = (product: Product) => !product.discontinued && !product.facts.some((fact) => blocked.includes(fact));
  const matches = (product: Product) => words.every((word) => (product.sku + " " + product.name).toLowerCase().includes(word));
  const instant: Row[] = active ? CATALOG_ON_SALE.filter((product) => available(product) && matches(product)).map((product) => ({ product })) : [];
  const results = search.reply ? search.reply.matches.flatMap<Row>((match) => {
    const product = bySku.get(match.sku);
    return product && available(product) ? [{ product, match }] : [];
  }) : instant;
  const exclusions = Array.from(new Set(search.reply?.hidden.map(({ because }) => because) ?? []));
  const inOrder = (sku: string) => draft.find((line) => line.sku === sku)?.qty ?? 0;
  // An item that is no longer sold has no price until it is replaced, so it counts neither as cases nor as money.
  const pricedLines = prices ? draft.filter((line) => prices.has(line.sku)) : draft;
  const cases = pricedLines.reduce((sum, line) => sum + line.qty, 0);
  const orderTotal = prices ? pricedLines.reduce((sum, line) => sum + line.qty * (prices.get(line.sku)?.price ?? 0), 0) : null;
  const inCategory = (c: Category | "All") => CATALOG_ON_SALE.filter((product) => c === "All" || product.category === c);
  const listed = CATEGORIES.flatMap((c) => (category === "All" || c === category ? inCategory(c) : [])).map<Row>((product) => ({ product }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!search.busy && search.query.trim().length >= 3) ask(search.query.trim());
  }

  return (
    <>
      <PageHead title="Catalog" note={`Contract prices for ${customerName}`}>
        <button className="button" onClick={onOpenOrder}>
          <CalendarCheck className="icon" />{plural(cases, "case")} for Friday{orderTotal !== null && <b>{usd(orderTotal)}</b>}
        </button>
      </PageHead>

      <form className="catalog-search" role="search" onSubmit={submit}>
        <SearchIcon className="icon" />
        <input value={search.query} onChange={(event) => change(event.target.value)} placeholder="Name, SKU, or what you need it for" aria-label="Search the catalog" maxLength={300} autoComplete="off" />
        {search.query && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => change("")}><X className="icon" /></button>}
        <button className="button button-main" disabled={search.busy}>{search.busy ? "Searching…" : "Search"}</button>
      </form>
      {pricesFailed && <p className="error" role="alert">Prices and stock aren’t available. Refresh to try again.</p>}

      {active ? (
        <section className="card" aria-label="Search results" aria-busy={search.busy}>
          <header className="card-head results-head">
            <h2 aria-live="polite">{plural(results.length, "result")}</h2>
            {exclusions.length > 0 && <p>Left out: {exclusions.join("; ")}</p>}
            {search.reply?.mode === "example" && <p>Saved answer for this example. Prices and stock are live.</p>}
          </header>
          {search.error && <p className="error" role="alert">{search.error}</p>}
          {results.length > 0
            ? <ProductTable rows={results} prices={prices} readOnly={readOnly} inOrder={inOrder} onQty={onQty} />
            : !search.busy && <p className="quiet">{search.reply ? "No items match this request." : "No name or SKU matches. Press Enter to search by need."}</p>}
          {!!search.reply?.questions.length && results.length > 0 && <Questions title="Check before ordering" items={search.reply.questions} />}
          {search.reply?.usage && <AiCost usage={search.reply.usage} />}
        </section>
      ) : (
        <>
          <p className="examples">Ask in your own words: {EXAMPLES.map(({ label, request }) => <button key={label} className="link" onClick={() => ask(request)}>{label}</button>)}</p>
          <div className="catalog-grid">
            <div className="categories" role="group" aria-label="Category">
              {(["All", ...CATEGORIES] as const).map((c) => (
                <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}<span>{inCategory(c).length}</span></button>
              ))}
            </div>
            <section className="card">
              <ProductTable rows={listed} prices={prices} readOnly={readOnly} inOrder={inOrder} onQty={onQty} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

function stockWords({ onHand, restockOn }: Stock) {
  if (onHand === 0) return restockOn ? `Back ${shortDate(restockOn)}` : "Out of stock";
  return restockOn ? `${onHand} cases, more ${shortDate(restockOn)}` : `${onHand} cases`;
}

function ProductTable({ rows, prices, readOnly, inOrder, onQty }: {
  rows: Row[]; prices: Map<string, Priced> | null; readOnly: boolean; inOrder: (sku: string) => number; onQty: (sku: string, qty: number) => void;
}) {
  return (
    <table className="table catalog-table">
      <thead><tr><th>Item</th><th>In stock</th><th className="num">Case price</th>{!readOnly && <th className="num">For Friday</th>}</tr></thead>
      <tbody>
        {rows.map(({ product, match }) => {
          const priced = prices?.get(product.sku);
          const qty = inOrder(product.sku);
          const suggested = match?.cases ?? 1;
          return (
            <tr key={product.sku}>
              <td>
                <b>{product.name}</b>
                <small>{product.sku}, {packLabel(product)}</small>
                {match && <small>{match.reason || match.retrieval}</small>}
              </td>
              <td className={priced?.stock.restockOn ? "act" : undefined}>{priced && stockWords(priced.stock)}</td>
              <td className="num"><b>{priced && usd(priced.price)}</b></td>
              {!readOnly && (
                <td className="num">
                  {qty > 0
                    ? <Stepper qty={qty} name={product.name} onQty={(next) => onQty(product.sku, next)} />
                    : <button className="button button-small" onClick={() => onQty(product.sku, suggested)}><Plus className="icon" />{suggested > 1 ? `Add ${suggested}` : "Add"}</button>}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
