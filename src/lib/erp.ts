// Prices and stock come from Northfield's ERP. The app talks to it only through this interface,
// so the demo data below can be swapped for a real connector without touching the screens.

export type Stock = { onHand: number; restockOn?: string };

export interface Erp {
  /** Today's case price on this customer's contract. */
  casePrice(customerId: string, sku: string): number;
  /** The case price on a given day before any contract. */
  listPrice(sku: string, on: string): number;
  stock(sku: string): Stock;
}

// List prices per case. Contracts below override some of them.
const LIST_PRICE: Record<string, number> = {
  "PC-2OZ": 42, "PC-2OZ-S2": 45, "PC-2OZ-BLK": 41, "PC-2OZ-CMP": 58, "PC-325": 47, "LID-200": 39,
  "FS-DELI16": 38, "FS-DELI32": 46, "FS-FOIL18": 29, "FS-WRAP18": 24,
  "GL-NIT-M": 32, "GL-NIT-L": 32, "GL-VIN-M": 24, "GL-LAT-M": 27,
  "SW-FC": 16, "CL-BLE": 34, "CL-SS": 48, "CL-DISH": 46, "CL-QUAT": 62, "SP-GRN": 28,
  "PT-ROLL": 42, "NP-KRAFT": 52, "PT-ROLL-W": 49, "NP-DIN": 54, "TL-4045": 37,
};

// Before this day these items had a lower list price.
const LIST_PRICE_RISE = { on: "2026-12-14", before: { "GL-NIT-M": 30, "SW-FC": 15, "CL-BLE": 32 } as Record<string, number> };

const CONTRACT_PRICE: Record<string, Record<string, number>> = {
  bellwood: { "TL-4045": 35, "NP-DIN": 51 },
  harbor: { "GL-NIT-M": 29, "SW-FC": 15, "FS-DELI16": 36, "NP-KRAFT": 51, "CL-DISH": 45 },
  fenwick: { "PC-2OZ-S2": 39, "GL-NIT-M": 26, "CL-BLE": 29, "PT-ROLL": 35, "TL-4045": 33, "CL-DISH": 40, "FS-FOIL18": 25, "NP-DIN": 45 },
  millstreet: { "GL-VIN-M": 23, "FS-FOIL18": 28, "PT-ROLL": 41, "CL-DISH": 44 },
  quarry: { "PT-ROLL": 41, "TL-4045": 36, "CL-QUAT": 59, "FS-DELI32": 43 },
  alder: { "CL-BLE": 32, "PT-ROLL": 41, "TL-4045": 36 },
};

// Cases on hand today. Anything not listed has plenty.
const STOCK: Record<string, Stock> = {
  "PC-2OZ": { onHand: 0 },
  "PC-2OZ-BLK": { onHand: 0, restockOn: "2027-01-08" },
  "PC-2OZ-CMP": { onHand: 12 },
  "SW-FC": { onHand: 7, restockOn: "2027-01-06" },
  "GL-NIT-L": { onHand: 3, restockOn: "2026-12-29" },
  "FS-FOIL18": { onHand: 0, restockOn: "2026-12-30" },
};

export const demoErp: Erp = {
  casePrice(customerId, sku) {
    const price = CONTRACT_PRICE[customerId]?.[sku] ?? LIST_PRICE[sku];
    if (price === undefined) throw new Error(`No price for ${sku}`);
    return price;
  },
  listPrice(sku, on) {
    const price = (on < LIST_PRICE_RISE.on ? LIST_PRICE_RISE.before[sku] : undefined) ?? LIST_PRICE[sku];
    if (price === undefined) throw new Error(`No list price for ${sku}`);
    return price;
  },
  stock(sku) {
    return STOCK[sku] ?? { onHand: 200 };
  },
};
