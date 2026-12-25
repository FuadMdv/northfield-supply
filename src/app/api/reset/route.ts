import { NextResponse } from "next/server";
import { store } from "@/lib/store";

// Every night Vercel calls this with CRON_SECRET (vercel.json), so what one visitor changed is gone for the next.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  await store().reset();
  return NextResponse.json({ ok: true });
}
