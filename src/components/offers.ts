import type { AiUsage } from "@/lib/ai";
import { shortDate } from "@/lib/format";
import type { Offer } from "@/lib/substitutes";
import { sendJson } from "./ui";

/** The replacements offered for a discontinued item, best match first. */
export type OfferSet = { offers: Offer[]; usage?: AiUsage; example: boolean };

export const loadOffers = (sku: string) => sendJson<OfferSet>("/api/substitutes", "POST", { sku });

/** Stock has its own line on the screen, so the reason does not repeat it. */
export const withoutStock = (reason: string) =>
  reason.replace(/(?:[;,]\s*|\s+and\s+)(?:in stock|on backorder(?:[,]? (?:back|until) [^.]+)?|ships now)\.?$/i, "").replace(/\.$/, "");

export function arrivesOn({ stock }: Offer, qty: number) {
  if (stock.onHand >= qty) return "Arrives Friday";
  if (stock.onHand > 0) return `${stock.onHand} of ${qty} on Friday`;
  return stock.restockOn ? `Back ${shortDate(stock.restockOn)}` : "Out of stock";
}
