import { NextResponse } from "next/server";
import { CATALOG } from "@/lib/catalog";
import { demoErp } from "@/lib/erp";
import { currentUser, customerOf } from "@/lib/store";

// Catalog with this customer's contract prices and today's stock.
export async function GET() {
  const customer = customerOf(await currentUser());
  const items = CATALOG.filter((p) => !p.discontinued).map((p) => ({ sku: p.sku, price: demoErp.casePrice(customer.id, p.sku), stock: demoErp.stock(p.sku) }));
  return NextResponse.json(items);
}
