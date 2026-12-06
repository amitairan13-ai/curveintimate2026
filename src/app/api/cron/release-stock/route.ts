import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { releaseExpiredReservations } from "@/lib/orders";

export async function GET(req: Request) {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const released = await releaseExpiredReservations();
  return NextResponse.json({ released });
}
