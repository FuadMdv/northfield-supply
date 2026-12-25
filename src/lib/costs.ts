// What Northfield pays per case, from the ERP. Kept apart from prices so that no screen imports it
// by accident: tests/routes.test.ts checks that this file never reaches the browser.

const CASE_COST: Record<string, number> = {
  "PC-2OZ": 32, "PC-2OZ-S2": 35, "PC-2OZ-BLK": 31, "PC-2OZ-CMP": 45, "PC-325": 36, "LID-200": 30,
  "FS-DELI16": 29, "FS-DELI32": 35, "FS-FOIL18": 22, "FS-WRAP18": 18,
  "GL-NIT-M": 24, "GL-NIT-L": 24, "GL-VIN-M": 18, "GL-LAT-M": 20,
  "SW-FC": 12, "CL-BLE": 25, "CL-SS": 37, "CL-DISH": 35, "CL-QUAT": 47, "SP-GRN": 21,
  "PT-ROLL": 33, "NP-KRAFT": 40, "PT-ROLL-W": 38, "NP-DIN": 41, "TL-4045": 28,
};

export function caseCost(sku: string): number {
  const cost = CASE_COST[sku];
  if (cost === undefined) throw new Error(`No cost for ${sku}`);
  return cost;
}
