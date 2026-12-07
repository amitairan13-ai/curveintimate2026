import { NextResponse } from "next/server";
import { getCustomer } from "@/lib/customer-auth";
import { addFavourite, removeFavourite, VISITOR_RE } from "@/lib/favourites";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Save / unsave a favourite. The heart works on the device regardless; this tells the team. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { productId?: unknown; visitorId?: unknown; action?: unknown } | null;
  const productId = typeof b?.productId === "string" ? b.productId : "";
  const visitorId = typeof b?.visitorId === "string" ? b.visitorId : "";
  if (!UUID.test(productId) || !VISITOR_RE.test(visitorId) || (b?.action !== "add" && b?.action !== "remove")) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!(await rateLimit(`fav:${await clientIp()}`, 60, 600))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    if (b.action === "remove") { await removeFavourite(productId, visitorId); return NextResponse.json({ ok: true }); }
    const customer = await getCustomer();
    return NextResponse.json(await addFavourite(productId, visitorId, customer));
  } catch (err) {
    console.error("[favourites]", err);
    return NextResponse.json({ error: "Couldn't save just now" }, { status: 500 });
  }
}
