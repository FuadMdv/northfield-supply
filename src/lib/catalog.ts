import type { Product } from "./types";

// Northfield's catalog (made up for the demo). Prices and stock are not here:
// they live in the ERP, see erp.ts.
export const CATALOG: Product[] = [
  // Portion cups
  { sku: "PC-2OZ", name: "Clear portion cups, 2 oz", category: "Disposables", kind: "portion cup", size: "2 oz", packUnits: 2500, unit: "cup", facts: ["clear", "fits 200-series lids"], discontinued: true },
  { sku: "PC-2OZ-S2", name: "Clear portion cups, 2 oz, Series 2", category: "Disposables", kind: "portion cup", size: "2 oz", packUnits: 2500, unit: "cup", facts: ["clear", "fits 200-series lids", "thicker wall"] },
  { sku: "PC-2OZ-BLK", name: "Black portion cups, 2 oz", category: "Disposables", kind: "portion cup", size: "2 oz", packUnits: 2500, unit: "cup", facts: ["black", "fits 200-series lids"] },
  { sku: "PC-2OZ-CMP", name: "Compostable portion cups, 2 oz", category: "Disposables", kind: "portion cup", size: "2 oz", packUnits: 2000, unit: "cup", facts: ["compostable", "needs compostable lids"] },
  { sku: "PC-325", name: "Clear portion cups, 3.25 oz", category: "Disposables", kind: "portion cup", size: "3.25 oz", packUnits: 2500, unit: "cup", facts: ["clear", "fits 300-series lids"] },
  { sku: "LID-200", name: "Lids for 200-series portion cups", category: "Disposables", kind: "portion cup lid", packUnits: 2500, unit: "lid", facts: ["clear"] },

  // Food storage
  { sku: "FS-DELI16", name: "Deli containers with lids, 16 oz", category: "Food storage", kind: "deli container", size: "16 oz", packUnits: 240, unit: "container", facts: ["clear", "microwave safe"] },
  { sku: "FS-DELI32", name: "Deli containers with lids, 32 oz", category: "Food storage", kind: "deli container", size: "32 oz", packUnits: 240, unit: "container", facts: ["clear", "microwave safe"] },
  { sku: "FS-FOIL18", name: "Foil roll, 18 in, heavy duty", category: "Food storage", kind: "foil roll", size: "18 in", packUnits: 1, unit: "roll", facts: ["500 ft"] },
  { sku: "FS-WRAP18", name: "Film wrap, 18 in", category: "Food storage", kind: "film wrap", size: "18 in", packUnits: 1, unit: "roll", facts: ["2,000 ft", "cutter box"] },

  // Gloves
  { sku: "GL-NIT-M", name: "Nitrile gloves, medium", category: "Gloves", kind: "disposable glove", size: "Medium", packUnits: 1000, unit: "glove", facts: ["food safe", "powder free", "blue"] },
  { sku: "GL-NIT-L", name: "Nitrile gloves, large", category: "Gloves", kind: "disposable glove", size: "Large", packUnits: 1000, unit: "glove", facts: ["food safe", "powder free", "blue"] },
  { sku: "GL-VIN-M", name: "Vinyl gloves, medium", category: "Gloves", kind: "disposable glove", size: "Medium", packUnits: 1000, unit: "glove", facts: ["food safe", "powder free", "clear"] },
  { sku: "GL-LAT-M", name: "Latex gloves, medium", category: "Gloves", kind: "disposable glove", size: "Medium", packUnits: 1000, unit: "glove", facts: ["latex", "powder free"] },

  // Cleaning
  { sku: "SW-FC", name: "Food-contact sanitizer wipes", category: "Cleaning", kind: "sanitizer wipe", packUnits: 6, unit: "tub", facts: ["no rinse", "food-contact safe"] },
  { sku: "CL-BLE", name: "Bleach, unscented", category: "Cleaning", kind: "bleach", packUnits: 6, unit: "gallon", facts: ["unscented"] },
  { sku: "CL-SS", name: "Stainless steel cleaner", category: "Cleaning", kind: "surface cleaner", packUnits: 6, unit: "bottle", facts: ["stainless surfaces", "unscented"] },
  { sku: "CL-DISH", name: "Pot and pan detergent", category: "Cleaning", kind: "dish detergent", packUnits: 4, unit: "gallon", facts: ["unscented"] },
  { sku: "CL-QUAT", name: "Quat sanitizer concentrate", category: "Cleaning", kind: "sanitizer concentrate", packUnits: 4, unit: "gallon", facts: ["food-contact safe", "needs test strips"] },
  { sku: "SP-GRN", name: "Scrub pads, green", category: "Cleaning", kind: "scrub pad", packUnits: 60, unit: "pad", facts: ["medium duty"] },

  // Paper
  { sku: "PT-ROLL", name: "Roll towels, natural", category: "Paper", kind: "roll towel", size: "8 in", packUnits: 6, unit: "roll", facts: ["800 ft per roll", "fits hard-roll dispensers"] },
  { sku: "PT-ROLL-W", name: "Roll towels, white", category: "Paper", kind: "roll towel", size: "8 in", packUnits: 6, unit: "roll", facts: ["800 ft per roll", "fits hard-roll dispensers"] },
  { sku: "NP-KRAFT", name: "Dinner napkins, kraft, 2-ply", category: "Paper", kind: "napkin", packUnits: 3000, unit: "napkin", facts: ["kraft", "2-ply"], discontinued: true },
  { sku: "NP-DIN", name: "Dinner napkins, white, 2-ply", category: "Paper", kind: "napkin", packUnits: 3000, unit: "napkin", facts: ["2-ply"] },
  { sku: "TL-4045", name: "Trash liners, 40 to 45 gal", category: "Paper", kind: "trash liner", size: "40-45 gal", packUnits: 150, unit: "liner", facts: ["black", "1.5 mil"] },
];

export const bySku = new Map(CATALOG.map((p) => [p.sku, p]));

export function product(sku: string): Product {
  const found = bySku.get(sku);
  if (!found) throw new Error(`Unknown SKU ${sku}`);
  return found;
}

/** "2,500 cups per case" */
export const packLabel = (p: Product) => `${p.packUnits.toLocaleString("en-US")} ${p.unit}${p.packUnits === 1 ? "" : "s"} per case`;
