import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaff, visibleCustomers } from "@/lib/access";
import { forbidden, readBody } from "@/lib/api";
import { openInvoices } from "@/lib/receivables";
import { SALES_AS_OF } from "@/lib/sales";
import { currentUser, ordersVisibleTo, store } from "@/lib/store";
import type { User } from "@/lib/types";

async function load(user: User) {
  const mine = new Set(visibleCustomers(user).map((c) => c.id));
  const invoices = openInvoices(await ordersVisibleTo(user), await store().workLog()).filter((i) => mine.has(i.customerId));
  return { asOf: SALES_AS_OF, invoices };
}

// Unpaid invoices of the customers this person looks after.
export async function GET() {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("Payments are for Northfield staff.");
  return NextResponse.json(await load(user));
}

// Marks one invoice as paid. The money itself moves in the bank, not here.
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!isStaff(user)) return forbidden("Payments are for Northfield staff.");
  const body = await readBody(req, z.object({ invoiceId: z.string() }));
  if (body instanceof NextResponse) return body;
  const open = (await load(user)).invoices.some((i) => i.id === body.invoiceId);
  if (!open || !(await store().addWork({ kind: "paid", subject: body.invoiceId, by: user.id, on: SALES_AS_OF }))) {
    return NextResponse.json({ error: "This invoice is already paid." }, { status: 409 });
  }
  return NextResponse.json(await load(user));
}
