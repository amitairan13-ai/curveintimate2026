import { NextResponse } from "next/server";
import { markOrderPaid } from "@/lib/orders";
import { verifyWebhookSignature } from "@/lib/razorpay";

/** Backup path: confirms payments even if the shopper closes the browser before the callback. */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, sig)) return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  try {
    const evt = JSON.parse(raw);
    const payment = evt?.payload?.payment?.entity;
    if ((evt.event === "payment.captured" || evt.event === "order.paid") && payment?.order_id && payment?.id) {
      await markOrderPaid(payment.order_id, payment.id, "webhook");
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[razorpay/webhook]", err);
    // 500 makes Razorpay retry later.
    return NextResponse.json({ error: "temporary failure" }, { status: 500 });
  }
}
