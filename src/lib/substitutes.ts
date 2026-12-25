import { z } from "zod";
import { CATALOG, packLabel, product } from "./catalog";
import type { Erp, Stock } from "./erp";
import { shortDate } from "./format";
import { newFacts } from "./grounding";
import type { Customer, Product } from "./types";

// Replacements for a discontinued item, in two steps:
// 1. Rules in code decide which products may stand in at all (same kind and size, a similar pack,
//    nothing the customer has blocked). The AI never sees anything else.
// 2. The AI ranks those few and says why in one plain sentence. Prices are added by code.

export type Candidate = { product: Product; price: number; stock: Stock };

export type Offer = Candidate & {
  /** Change in price per unit against what the customer paid for the old item, e.g. 0.07 = 7% more. */
  unitChange: number;
  reason: string;
  /** "ai" when the reason is Claude's, "rules" when it was written from the product facts. */
  reasonBy: "ai" | "rules";
};

const PACK_TOLERANCE = 0.25;

export function candidates(item: Product, customer: Customer, erp: Erp): Candidate[] {
  return CATALOG.filter(
    (p) =>
      p.sku !== item.sku &&
      !p.discontinued &&
      p.kind === item.kind &&
      p.size === item.size &&
      Math.abs(p.packUnits - item.packUnits) <= item.packUnits * PACK_TOLERANCE &&
      !p.facts.some((fact) => customer.blocked.includes(fact)),
  ).map((p) => ({ product: p, price: erp.casePrice(customer.id, p.sku), stock: erp.stock(p.sku) }));
}

const stockFact = (s: Stock) => (s.onHand > 0 ? "in stock" : s.restockOn ? `on backorder, back ${shortDate(s.restockOn)}` : "out of stock");

/** One line per candidate: everything the model may say about it, and nothing else. */
export const describe = (c: Candidate) =>
  `${c.product.sku} | ${c.product.name} | ${packLabel(c.product)} | ${[...c.product.facts, stockFact(c.stock)].join(", ")}`;

export const RankSchema = z.object({
  picks: z.array(z.object({
    sku: z.string().describe("A SKU from the candidate list"),
    reason: z.string().describe("One plain sentence for a kitchen manager, under 20 words"),
  })).describe("Best replacement first"),
});
export type Ranking = z.infer<typeof RankSchema>;

export const RANK_SYSTEM = `A restaurant's usual item was discontinued by its wholesaler. Rank the candidate replacements, best first.
Use only SKUs from the candidate list and only the facts written there. Do not mention prices: the screen shows them.
What matters most: it works with what the kitchen already has (same lids, same dispensers), then that it ships now, then everything else.
Each reason is one plain sentence a busy kitchen manager reads in two seconds.`;

export function rankPrompt(item: Product, list: Candidate[]): string {
  return `Discontinued: ${item.name} | ${packLabel(item)} | ${item.facts.join(", ")}\n\nCandidates:\n${list.map(describe).join("\n")}`;
}

/** A reason built from product facts, used when there is no AI answer or the AI's reason adds facts. */
function rulesReason(item: Product, c: Candidate): string {
  const shared = c.product.facts.filter((f) => item.facts.includes(f));
  const extra = c.product.facts.filter((f) => !item.facts.includes(f));
  const parts = [c.product.size && `Same ${c.product.size} size`, ...shared, ...extra.map((f) => `but ${f}`)].filter(Boolean);
  return `${parts.join(", ")}; ${stockFact(c.stock)}.`.replace(/^./, (ch) => ch.toUpperCase());
}

/**
 * Turns candidates and the model's ranking into offers. SKUs the model made up are dropped,
 * candidates it skipped go last, and a reason with facts not in the candidate line is replaced.
 */
export function toOffers(item: Product, lastPrice: number, list: Candidate[], ranking: Ranking | null): { offers: Offer[]; invented: string[] } {
  const bySku = new Map(list.map((c) => [c.product.sku, c]));
  const invented: string[] = [];
  const ranked: { c: Candidate; reason?: string }[] = [];
  for (const pick of ranking?.picks ?? []) {
    const c = bySku.get(pick.sku);
    if (!c) invented.push(pick.sku);
    else if (!ranked.some((r) => r.c === c)) ranked.push({ c, reason: pick.reason });
  }
  for (const c of list) if (!ranked.some((r) => r.c === c)) ranked.push({ c });

  const oldUnit = lastPrice / item.packUnits;
  const offers = ranked.map(({ c, reason }): Offer => {
    const grounded = reason !== undefined && newFacts(`${rankPrompt(item, list)} ${item.size ?? ""}`, reason).length === 0;
    return {
      ...c,
      unitChange: Math.round((c.price / c.product.packUnits / oldUnit - 1) * 100) / 100,
      reason: grounded ? reason : rulesReason(item, c),
      reasonBy: grounded ? "ai" : "rules",
    };
  });
  return { offers, invented };
}

// What Claude returns for Bellwood's discontinued 2 oz cups; shown, labelled as an example, without a key.
export const RECORDED_RANKINGS: Record<string, Ranking> = {
  "PC-2OZ": {
    picks: [
      { sku: "PC-2OZ-S2", reason: "The same clear cup with a thicker wall, and your 200-series lids still fit." },
      { sku: "PC-2OZ-BLK", reason: "Same size and the same lids, but black and on backorder until Jan 8." },
      { sku: "PC-2OZ-CMP", reason: "Compostable, but it needs compostable lids, so your current lids will not fit." },
    ],
  },
};

export const discontinuedIn = (skus: string[]) => skus.map(product).filter((p) => p.discontinued);
