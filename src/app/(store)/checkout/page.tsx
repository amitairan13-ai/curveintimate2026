import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { getCustomer } from "@/lib/customer-auth";
import { razorpayEnabled } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { INDIAN_STATES } from "@/lib/validation";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const [s, me] = await Promise.all([getSettings(), getCustomer()]);
  const prefill = me
    ? { name: me.name, email: me.email, phone: me.phone, address1: me.address.address1 ?? "", address2: me.address.address2 ?? "", city: me.address.city ?? "", state: me.address.state ?? "", pincode: me.address.pincode ?? "" }
    : undefined;
  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="font-serif text-4xl text-wine sm:text-5xl">Checkout</h1>
      {me ? (
        <p className="mt-2 text-sm text-muted">Signed in as {me.email}. This order will appear in <Link href="/account" className="underline underline-offset-2">My account</Link>.</p>
      ) : (
        <p className="mt-2 text-sm text-muted">
          Guest checkout — no account needed. Have an account? <Link href="/account/login?next=/checkout" className="font-medium text-plum underline underline-offset-2">Sign in</Link> for faster checkout.
        </p>
      )}
      <CheckoutForm states={[...INDIAN_STATES]} onlineEnabled={razorpayEnabled()} codEnabled={s.codEnabled} prefill={prefill} />
    </div>
  );
}
