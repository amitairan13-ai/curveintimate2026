import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/lib/money";
import { getOrder, maskPhone } from "@/lib/order-view";
import { getSettings } from "@/lib/settings";
import { STATUS_LABEL } from "@/lib/types";
import { PurchaseEvent } from "@/components/analytics/purchase-event";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/order/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const [o, s] = await Promise.all([getOrder(id), getSettings()]);
  if (!o) notFound();
  const isNew = sp.new === "1";
  const awaiting = o.status === "pending_payment";

  return (
    <div className="container-page max-w-3xl py-12 sm:py-16">
      {isNew && !awaiting && o.status !== "cancelled" && (
        <PurchaseEvent orderNumber={o.order_number} total={o.total} shipping={o.shipping_fee}
          items={o.items.map((it) => ({ id: it.product_id ?? it.sku, name: it.name, variant: [it.size, it.color].filter(Boolean).join(" / "), price: it.unit_price, quantity: it.quantity }))} />
      )}
      <div className="text-center">
        <p className="eyebrow">Order {o.order_number}</p>
        <h1 className="mt-3 font-serif text-4xl text-wine sm:text-5xl">
          {awaiting ? "Confirming your payment…" : o.status === "cancelled" ? "This order was cancelled" : isNew ? `Thank you, ${o.customer_name.split(" ")[0]}!` : STATUS_LABEL[o.status]}
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-muted">
          {awaiting
            ? sp.verify === "pending" ? "We're waiting for confirmation from the payment provider. Refresh this page in a minute — if money was deducted, your order is safe." : "If you've completed payment, this page will update shortly. Refresh in a minute."
            : o.status === "payment_review" ? "We received your payment and our team is reviewing your order. We'll contact you shortly."
            : isNew ? `Your order is confirmed. We'll send updates to ${o.customer_email}. Expected dispatch: ${s.dispatchDays}.` : `Status: ${STATUS_LABEL[o.status]}`}
        </p>
        {o.tracking_url && /^https?:\/\//.test(o.tracking_url) && <a href={o.tracking_url} target="_blank" rel="noopener noreferrer" className="btn-primary mt-6">Track shipment</a>}
      </div>

      <section className="mt-12 bg-white p-6 sm:p-8">
        <h2 className="text-sm font-semibold uppercase tracking-widest">Items</h2>
        <ul className="mt-4 divide-y divide-line">
          {o.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-4 py-3 text-sm">
              <span>{it.name} <span className="text-muted">— {it.size}{it.color ? `, ${it.color}` : ""} × {it.quantity}</span></span>
              <span>{formatINR(it.unit_price * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(o.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{o.shipping_fee ? formatINR(o.shipping_fee) : "Free"}</dd></div>
          {o.cod_fee > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatINR(o.cod_fee)}</dd></div>}
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatINR(o.total)}</dd></div>
          <div className="flex justify-between text-muted"><dt>Payment</dt><dd>{o.payment_method === "cod" ? "Cash on delivery" : "Online"} · {o.payment_status}</dd></div>
        </dl>
        <div className="mt-6 border-t border-line pt-4 text-sm">
          <h3 className="font-semibold">Delivering to</h3>
          <p className="mt-1 leading-6 text-muted">{o.customer_name}, {o.address_line1}{o.address_line2 ? `, ${o.address_line2}` : ""}, {o.city}, {o.state} {o.pincode} · {maskPhone(o.customer_phone)}</p>
        </div>
      </section>
      <p className="mt-8 text-center text-sm text-muted">
        Save this page to check your order anytime, or use <Link href="/track" className="underline">order tracking</Link>. Questions? <Link href="/pages/contact" className="underline">Contact us</Link> with your order number.
      </p>
      <div className="mt-8 text-center"><Link href="/shop" className="btn-secondary">Continue shopping</Link></div>
    </div>
  );
}
