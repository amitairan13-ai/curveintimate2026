import type { Metadata } from "next";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { razorpayEnabled } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { INDIAN_STATES } from "@/lib/validation";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const s = await getSettings();
  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="font-serif text-4xl text-wine sm:text-5xl">Checkout</h1>
      <p className="mt-2 text-sm text-muted">Guest checkout — no account needed.</p>
      <CheckoutForm states={[...INDIAN_STATES]} onlineEnabled={razorpayEnabled()} codEnabled={s.codEnabled} />
    </div>
  );
}
