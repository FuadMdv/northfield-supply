import { useCallback, useEffect, useState } from "react";
import type { AccountHealth, LapsedCustomer } from "@/lib/accounts";
import { droppedItem, type DroppedItem } from "@/lib/desk";
import type { ReorderForecast } from "@/lib/forecast";
import type { Offer } from "@/lib/substitutes";
import type { Stock } from "@/lib/erp";
import type { ReplacementStat } from "@/lib/types";
import { sendJson } from "../ui";

/** The customer to win back first, with the best replacement for an item they had dropped. */
export type WinBack = { lapsed: LapsedCustomer; dropped?: DroppedItem; offer?: Offer; recorded: boolean };

export type Desk = {
  asOf: string;
  accounts: AccountHealth[];
  marginFloor: number;
  lapsed: LapsedCustomer[];
  forecasts: ReorderForecast[];
  stock: Map<string, Stock>;
  replacements: ReplacementStat[];
  shortages: { sku: string; orders: number; casesShort: number }[];
  winBack?: WinBack;
};

async function load<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function findWinBack(lapsed: LapsedCustomer, forecasts: ReorderForecast[]): Promise<WinBack> {
  const dropped = droppedItem(lapsed, forecasts);
  if (!dropped) return { lapsed, recorded: false };
  // The card still works without a replacement, so a failed ranking does not take the screen down.
  const ranked = await sendJson<{ offers: Offer[]; example: boolean }>("/api/substitutes", "POST", { sku: dropped.sku, customerId: lapsed.customerId }).catch(() => null);
  return { lapsed, dropped, offer: ranked?.offers[0], recorded: ranked?.example ?? false };
}

async function loadDesk(): Promise<Desk> {
  const [office, { lapsed }, { forecasts }, catalog] = await Promise.all([
    load<Pick<Desk, "asOf" | "accounts" | "marginFloor" | "replacements" | "shortages">>("/api/backoffice"),
    load<Pick<Desk, "lapsed">>("/api/lapsed"),
    load<Pick<Desk, "forecasts">>("/api/forecast"),
    load<{ sku: string; stock: Stock }[]>("/api/catalog"),
  ]);
  return {
    ...office, lapsed, forecasts,
    stock: new Map(catalog.map((item) => [item.sku, item.stock])),
    winBack: lapsed[0] && (await findWinBack(lapsed[0], forecasts)),
  };
}

/** Everything the staff screens show. `reload` is for after a change, such as a new margin floor. */
export function useDesk() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => loadDesk().then(setDesk, () => setError("Could not load your customers. Refresh the page.")), []);
  useEffect(() => void reload(), [reload]);
  return { desk, error, reload };
}
