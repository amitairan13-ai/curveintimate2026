import { NextResponse } from "next/server";
import { z } from "zod";
import { markOrderPaid } from "@/lib/orders";
import { verifyPaymentSignature } from "@/lib/razorpay";

const body = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid payment response" }, { status: 400 });
  const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: sig } = parsed.data;
  if (!verifyPaymentSignature(o, p, sig)) {
    return NextResponse.json({ error: "Payment could not be verified. If money was deducted, it will be reconciled automatically — please contact us with your order number." }, { status: 400 });
  }
  try {
    const res = await markOrderPaid(o, p, "checkout");
    if (!res) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    console.error("[razorpay/verify]", err);
    return NextResponse.json({ error: "We received your payment but couldn't update the order yet. It will be confirmed shortly." }, { status: 500 });
  }
}
