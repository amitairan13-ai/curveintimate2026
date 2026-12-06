import { NextResponse } from "next/server";
import { z } from "zod";
import { computeTotals } from "@/lib/cart-math";
import { quoteCart } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { cartLineSchema } from "@/lib/validation";

const body = z.object({ items: z.array(cartLineSchema).max(30), paymentMethod: z.enum(["cod", "razorpay"]).nullable().optional() });

export async function POST(req: Request) {
  let parsed;
  try {
    parsed = body.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "Invalid bag contents" }, { status: 400 });
  try {
    const [lines, s] = await Promise.all([quoteCart(parsed.data.items), getSettings()]);
    const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const totals = computeTotals(subtotal, s, parsed.data.paymentMethod ?? null);
    return NextResponse.json({ lines, totals, rules: { freeShippingThreshold: s.freeShippingThreshold, codEnabled: s.codEnabled, codFee: s.codFee, codMaxOrder: s.codMaxOrder } }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[cart/quote]", err);
    return NextResponse.json({ error: "We couldn't check your bag right now. Please try again." }, { status: 503 });
  }
}
