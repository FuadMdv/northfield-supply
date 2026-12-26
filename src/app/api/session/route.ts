import { NextResponse } from "next/server";
import { z } from "zod";
import { readBody } from "@/lib/api";
import { USERS } from "@/lib/seed";
import { currentUser, customerOf, USER_COOKIE, withBalance } from "@/lib/store";

export async function GET() {
  const user = await currentUser();
  return NextResponse.json({ user, customer: await withBalance(customerOf(user)), users: USERS });
}

// Demo only: switch between the four people to see what each role may do.
export async function POST(req: Request) {
  const body = await readBody(req, z.object({ userId: z.enum(USERS.map((u) => u.id) as [string, ...string[]]) }));
  if (body instanceof NextResponse) return body;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(USER_COOKIE, body.userId, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
