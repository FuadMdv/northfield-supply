import type { ReorderForecast } from "@/lib/forecast";

export type Week = { on: string; total: number };

/** The buying history of an item. It carries on under the new SKU once a replacement has been bought. */
export const historyOf = (forecasts: ReorderForecast[], sku: string) => forecasts.find((f) => f.sku === sku || f.replaced === sku);

export const casesOn = (history: ReorderForecast | undefined, on: string) => history?.past.find((p) => p.on === on)?.qty ?? 0;
