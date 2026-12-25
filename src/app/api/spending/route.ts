import { NextResponse } from "next/server";
import { spending } from "@/lib/sales";
import { currentUser } from "@/lib/store";

// The customer's own totals by date, for the chart on the overview.
export async function GET() {
  const user = await currentUser();
  return NextResponse.json(spending(user.customerId));
}
