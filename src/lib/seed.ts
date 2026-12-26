import type { Customer, Decision, Order, OrderLine, User } from "./types";

// Demo data. Everyone and every business here is made up.

export const USERS: User[] = [
  { id: "maya", name: "Maya Bennett", role: "buyer", title: "Kitchen manager, Bellwood Bistro", customerId: "bellwood", orderLimit: 1500 },
  { id: "daniel", name: "Daniel Okafor", role: "approver", title: "Owner, Bellwood Bistro", customerId: "bellwood" },
  { id: "priya", name: "Priya Shah", role: "rep", title: "Account rep, Northfield Supply", customerId: "bellwood" },
  { id: "helen", name: "Helen Brandt", role: "owner", title: "Owner, Northfield Supply", customerId: "bellwood" },
];

export const CUSTOMERS: Customer[] = [
  { id: "bellwood", name: "Bellwood Bistro", address: "Chase Street, Riverside District", creditLimit: 8000, openInvoices: 2906, blocked: ["latex"], repId: "priya" },
  { id: "harbor", name: "Harbor Lane Café", address: "Harbor Lane, Old Port", creditLimit: 5000, openInvoices: 725, blocked: [], repId: "priya" },
  { id: "fenwick", name: "Fenwick Grill", address: "Fenwick Avenue, Northgate", creditLimit: 6000, openInvoices: 4580, blocked: ["compostable"], repId: "priya" },
  { id: "millstreet", name: "Mill Street Bakery", address: "Mill Street, Riverside District", creditLimit: 4000, openInvoices: 910, blocked: [], repId: "priya" },
  { id: "quarry", name: "Quarry Road Canteen", address: "Quarry Road, Northgate", creditLimit: 3000, openInvoices: 565, blocked: [], repId: "priya" },
  { id: "alder", name: "Alder Street Diner", address: "Alder Street, Old Port", creditLimit: 5000, openInvoices: 0, blocked: [], repId: "priya" },
];

const total = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + l.qty * l.casePrice, 0);
const order = (id: string, placedOn: string, lines: OrderLine[], approvedBy?: string): Order => ({
  id, customerId: "bellwood", placedBy: "maya", placedOn, status: "delivered", lines, total: total(lines), ...(approvedBy ? { approvedBy } : {}),
});

// Bellwood reorders every Friday. The newest order is the one "Repeat last order" starts from.
export const ORDERS: Order[] = [
  order("NF-10482", "2026-12-11", [
    { sku: "PC-2OZ", qty: 6, casePrice: 42 },
    { sku: "GL-NIT-M", qty: 8, casePrice: 30 },
    { sku: "SW-FC", qty: 12, casePrice: 15 },
    { sku: "CL-BLE", qty: 4, casePrice: 32 },
    { sku: "PT-ROLL", qty: 6, casePrice: 42 },
    { sku: "FS-DELI16", qty: 4, casePrice: 38 },
    { sku: "TL-4045", qty: 5, casePrice: 36 },
    { sku: "CL-DISH", qty: 2, casePrice: 46 },
  ]),
  order("NF-10391", "2026-12-04", [
    { sku: "PC-2OZ", qty: 6, casePrice: 42 },
    { sku: "GL-NIT-M", qty: 8, casePrice: 30 },
    { sku: "SW-FC", qty: 10, casePrice: 15 },
    { sku: "CL-BLE", qty: 4, casePrice: 32 },
    { sku: "PT-ROLL", qty: 6, casePrice: 42 },
    { sku: "FS-DELI16", qty: 6, casePrice: 38 },
    { sku: "TL-4045", qty: 5, casePrice: 36 },
  ]),
  order("NF-10307", "2026-11-27", [
    { sku: "PC-2OZ", qty: 8, casePrice: 42 },
    { sku: "GL-NIT-M", qty: 10, casePrice: 30 },
    { sku: "SW-FC", qty: 12, casePrice: 15 },
    { sku: "PT-ROLL", qty: 8, casePrice: 42 },
    { sku: "FS-DELI16", qty: 6, casePrice: 38 },
    { sku: "TL-4045", qty: 6, casePrice: 36 },
    { sku: "NP-DIN", qty: 2, casePrice: 51 },
    { sku: "CL-DISH", qty: 2, casePrice: 46 },
  ], "daniel"),
  order("NF-10236", "2026-11-20", [
    { sku: "PC-2OZ", qty: 6, casePrice: 42 },
    { sku: "GL-NIT-M", qty: 8, casePrice: 30 },
    { sku: "SW-FC", qty: 10, casePrice: 15 },
    { sku: "CL-BLE", qty: 4, casePrice: 32 },
    { sku: "PT-ROLL", qty: 6, casePrice: 42 },
    { sku: "TL-4045", qty: 4, casePrice: 36 },
  ]),
];

// Answers to offered replacements across Northfield's customers in the last 30 days.
export const DECISIONS: Decision[] = [
  { customerId: "harbor", discontinuedSku: "PC-2OZ", offeredSku: "PC-2OZ-CMP", accepted: false, on: "2026-12-16" },
  { customerId: "harbor", discontinuedSku: "PC-2OZ", offeredSku: "PC-2OZ-S2", accepted: true, on: "2026-12-16" },
  { customerId: "fenwick", discontinuedSku: "PC-2OZ", offeredSku: "PC-2OZ-S2", accepted: true, on: "2026-12-14" },
  { customerId: "millstreet", discontinuedSku: "PC-2OZ", offeredSku: "PC-2OZ-CMP", accepted: false, on: "2026-12-12" },
  { customerId: "millstreet", discontinuedSku: "NP-KRAFT", offeredSku: "NP-DIN", accepted: false, on: "2026-12-12" },
  { customerId: "fenwick", discontinuedSku: "NP-KRAFT", offeredSku: "NP-DIN", accepted: true, on: "2026-12-08" },
  { customerId: "harbor", discontinuedSku: "NP-KRAFT", offeredSku: "NP-DIN", accepted: false, on: "2026-12-03" },
];

// Lines that could not ship in full at reorder time, last 30 days.
export const SHORTAGES: { sku: string; orders: number; casesShort: number }[] = [
  { sku: "SW-FC", orders: 9, casesShort: 41 },
  { sku: "FS-FOIL18", orders: 6, casesShort: 14 },
  { sku: "GL-NIT-L", orders: 5, casesShort: 22 },
  { sku: "PC-2OZ-BLK", orders: 3, casesShort: 18 },
];
