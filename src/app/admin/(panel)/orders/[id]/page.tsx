import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderUpdater } from "@/components/admin/order-updater";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatINR } from "@/lib/money";
import { getOrder } from "@/lib/order-view";
import { STATUS_LABEL } from "@/lib/types";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { absoluteUrl } from "@/lib/email";
import { feedbackForOrder } from "@/lib/feedback";
import { whatsappLink } from "@/lib/notify";
import { requestFeedback } from "@/lib/order-notifications";
import { getSettings } from "@/lib/settings";

async function createFeedbackLinkAction(fd: FormData) {
  "use server";
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (/^[0-9a-f-]{36}$/i.test(id)) await requestFeedback(id);
  revalidatePath(`/admin/orders/${id}`);
}

export const metadata = { title: "Order" };

export default async function OrderDetail({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  const o = await getOrder(id);
  const [fb, settings] = o ? await Promise.all([feedbackForOrder(o.id).catch(() => null), getSettings()]) : [null, null];
  if (!o) notFound();
  const fmt = (d: Date) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-sm text-muted hover:text-ink">← Orders</Link>
          <h1 className="mt-1 flex items-center gap-3 font-serif text-4xl text-wine">{o.order_number} <StatusBadge status={o.status} label={STATUS_LABEL[o.status]} /></h1>
          <p className="text-sm text-muted">{fmt(o.created_at)} · {o.payment_method === "cod" ? "Cash on delivery" : "Paid online"} ({o.payment_status})</p>
        </div>
        <a href={`/admin/orders/${o.id}/slip`} target="_blank" className="btn-secondary">Print packing slip</a>
      </div>
      {o.status === "payment_review" && <p className="rounded border border-danger/40 bg-danger/5 p-4 text-sm text-danger">Payment arrived after this order&apos;s items were released and some went out of stock. Either restock and confirm, or refund the customer from your Razorpay dashboard and mark as Refunded.</p>}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <section className="card-admin">
            <h2 className="font-semibold">Items</h2>
            <ul className="mt-4 divide-y divide-line">
              {o.items.map((it, i) => (
                <li key={i} className="flex items-center gap-4 py-3 text-sm">
                  <span className="relative h-16 w-12 shrink-0 overflow-hidden bg-sand">{it.image_url && <Image src={it.image_url} alt="" fill sizes="48px" className="object-cover" />}</span>
                  <span className="flex-1">{it.product_id ? <Link href={`/admin/products/${it.product_id}`} className="font-medium hover:text-plum">{it.name}</Link> : <span className="font-medium">{it.name}</span>}
                    <span className="block text-muted">{it.size}{it.color ? ` · ${it.color}` : ""} · SKU {it.sku}</span></span>
                  <span>{it.quantity} × {formatINR(it.unit_price)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(o.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Shipping</dt><dd>{formatINR(o.shipping_fee)}</dd></div>
              {o.cod_fee > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatINR(o.cod_fee)}</dd></div>}
              <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatINR(o.total)}</dd></div>
            </dl>
          </section>
          <section className="card-admin">
            <h2 className="font-semibold">Timeline</h2>
            <ol className="mt-4 space-y-3 border-l border-line pl-4 text-sm">
              {o.events.map((e, i) => (
                <li key={i}><p className="font-medium">{STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] ?? e.status}</p>
                  <p className="text-muted">{e.note ? `${e.note} · ` : ""}{fmt(e.created_at)} · {e.actor}</p></li>
              ))}
            </ol>
          </section>
        </div>
        <div className="space-y-6">
          <section className="card-admin text-sm">
            <h2 className="font-semibold">Customer</h2>
            <p className="mt-3 font-medium">{o.customer_name}</p>
            <p><a href={`tel:+91${o.customer_phone}`} className="underline">+91 {o.customer_phone}</a> · <a href={`https://wa.me/91${o.customer_phone}`} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp</a></p>
            <p><a href={`mailto:${o.customer_email}`} className="underline">{o.customer_email}</a></p>
            <h3 className="mt-4 font-semibold">Ship to</h3>
            <p className="mt-1 leading-6">{o.address_line1}{o.address_line2 && <><br />{o.address_line2}</>}<br />{o.city}, {o.state} {o.pincode}</p>
            {o.customer_note && <p className="mt-3 rounded bg-sand/60 p-3"><b>Note:</b> {o.customer_note}</p>}
          </section>
          <OrderUpdater order={{ id: o.id, status: o.status, paymentStatus: o.payment_status as "pending", trackingUrl: o.tracking_url, internalNote: o.internal_note, paymentMethod: o.payment_method }} />
          <section className="card-admin text-sm">
            <h2 className="font-semibold">Customer feedback</h2>
            {fb?.submitted_at ? (
              <div className="mt-3 space-y-1">
                <p className="text-lg text-plum">{"★".repeat(fb.rating ?? 0)}<span className="text-line">{"★".repeat(5 - (fb.rating ?? 0))}</span></p>
                {fb.fit && <p>Fit: {fb.fit === "right" ? "Just right" : `Too ${fb.fit}`}</p>}
                {fb.comment && <p className="whitespace-pre-line rounded bg-sand/60 p-3">“{fb.comment}”</p>}
              </div>
            ) : fb ? (
              <div className="mt-3 space-y-3">
                <p className="text-muted">Waiting for the customer. {fb.emailed_at ? `Feedback email ${new Date(fb.emailed_at) > new Date() ? "goes out" : "was due"} ${new Date(fb.emailed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}.` : "No email on this order — send it on WhatsApp."}</p>
                {(() => {
                  const link = absoluteUrl(`/feedback/${fb.token}`);
                  const wa = whatsappLink(o.customer_phone, `Hi ${o.customer_name.split(" ")[0]}, thank you for shopping with ${settings?.brandName ?? "us"}! 💕 How do you like your order ${o.order_number}? Please share quick feedback here: ${link}`);
                  return (
                    <div className="flex flex-wrap gap-2">
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary !min-h-9 !py-1 text-xs">Send on WhatsApp</a>}
                      <a href={link} target="_blank" rel="noopener noreferrer" className="btn-secondary !min-h-9 !py-1 text-xs">Open form</a>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-muted">A feedback request is sent automatically {settings?.feedbackDelayDays ? `${settings.feedbackDelayDays} day(s) ` : ""}after you mark the order Delivered.</p>
                {o.status === "delivered" && (
                  <form action={createFeedbackLinkAction}><input type="hidden" name="id" value={o.id} /><button className="btn-secondary !min-h-9 !py-1 text-xs">Create feedback link now</button></form>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
