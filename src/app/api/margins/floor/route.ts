import { NextResponse } from "next/server";
import { z } from "zod";
import { forbidden, readBody } from "@/lib/api";
import { currentUser, store } from "@/lib/store";

// The owner sets the lowest margin an order may have, as a share: 0.15 is 15%.
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (user.role !== "owner") return forbidden("Only the owner can change the margin floor.");
  const body = await readBody(req, z.object({ floor: z.number().min(0).max(0.9) }));
  if (body instanceof NextResponse) return body;
  // Kept to a hundredth of a percent, as in the database.
  return NextResponse.json(await store().setMarginFloor(Math.round(body.floor * 10_000) / 10_000, user.id));
}
