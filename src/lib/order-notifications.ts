import "server-only";
import { sql } from "./db";
import { enqueueEmail, esc, kickOutbox, layout } from "./email";
import { formatINR } from "./money";
import { notifyAdmin, whatsappLink } from "./notify";
import { getSettings } from "./settings";
import { absoluteUrl } from "./email";

type OrderRow = {
  id: string; order_number: string; status: string; payment_method: string; customer_name: string; customer_email: string;
  customer_phone: string; city: string; state: string; total: number; tracking_url: string;
};

async function loadOrder(orderId: string) {
  const [o] = await sql()<OrderRow[]>`
    SELECT id, order_number, status, payment_method, customer_name, customer_email, customer_phone, city, state, total, tracking_url
    FROM orders WHERE id = ${orderId}`;
  if (!o) return null;
  const items = await sql()<{ name: string; size: string; color: string; quantity: number; line_total: number }[]>`
    SELECT name, size, color, quantity, (unit_price * quantity) AS line_total FROM order_items WHERE order_id = ${orderId} ORDER BY name`;
  return { o, items };
}

const first = (name: string) => name.trim().split(/\s+/)[0] || "there";

/**
 * A confirmed order (COD placed, or online payment received): confirmation email to the customer
 * and an alert to the team. Idempotent and never throws.
 */
export async function orderConfirmedNotifications(orderId: string): Promise<void> {
  try {
    const data = await loadOrder(orderId);
    if (!data) return;
    const { o, items } = data;
    const s = await getSettings();
    const list = items.map((i) => `<tr><td style="padding:6px 0">${esc(i.name)} <span style="color:#6b6160">— ${esc(i.size)}${i.color ? `, ${esc(i.color)}` : ""} × ${i.quantity}</span></td><td align="right">${esc(formatINR(i.line_total))}</td></tr>`).join("");
    if (o.customer_email) {
      await enqueueEmail(`order-confirm:${o.id}`, {
        to: o.customer_email,
        subject: `Order ${o.order_number} confirmed — ${s.brandName}`,
        html: layout({
          brand: s.brandName,
          title: `Thank you, ${first(o.customer_name)}!`,
          body: `<p>Your order <b>${esc(o.order_number)}</b> is confirmed${o.payment_method === "cod" ? " (cash on delivery)" : ""}. Expected dispatch: ${esc(s.dispatchDays)}.</p>
<table role="presentation" width="100%" style="border-top:1px solid #e9ded4;border-bottom:1px solid #e9ded4;margin:16px 0;font-size:14px">${list}
<tr><td style="padding:8px 0;font-weight:bold">Total</td><td align="right" style="font-weight:bold">${esc(formatINR(o.total))}</td></tr></table>
<p style="font-size:13px;color:#6b6160">Delivering to ${esc(o.city)}, ${esc(o.state)}. Questions? Just reply to this email${s.contactPhone ? ` or call ${esc(s.contactPhone)}` : ""}.</p>`,
          cta: { label: "View your order", href: `/order/${o.id}` },
          footer: `${esc(s.legalName || s.brandName)} · ${esc(s.contactEmail)}`,
        }),
        text: `Your order ${o.order_number} is confirmed. Total ${formatINR(o.total)}. View it: ${absoluteUrl(`/order/${o.id}`)}`,
      });
    }
    await notifyAdmin({
      kind: "order",
      title: `New order ${o.order_number} — ${formatINR(o.total)}`,
      body: `${o.customer_name} · ${o.customer_phone} · ${o.city}, ${o.state}\n${o.payment_method === "cod" ? "Cash on delivery" : "Paid online"}\n${items.map((i) => `• ${i.name} (${i.size}${i.color ? `, ${i.color}` : ""}) × ${i.quantity}`).join("\n")}`,
      link: `/admin/orders/${o.id}`,
      dedupeKey: `order:${o.id}`,
      email: true,
    });
    kickOutbox();
  } catch (err) {
    console.error("[order-notifications] confirmed failed:", err);
  }
}

/** Status emails to the customer: shipped (with tracking) and delivered (+ feedback request). Never throws. */
export async function orderStatusNotifications(orderId: string, status: string): Promise<void> {
  try {
    if (status !== "shipped" && status !== "delivered") return;
    const data = await loadOrder(orderId);
    if (!data || !data.o.customer_email) {
      if (status === "delivered") await requestFeedback(orderId);
      return;
    }
    const { o } = data;
    const s = await getSettings();
    if (status === "shipped") {
      const tracking = /^https?:\/\//.test(o.tracking_url) ? o.tracking_url : "";
      await enqueueEmail(`order-shipped:${o.id}`, {
        to: o.customer_email,
        subject: `Your order ${o.order_number} is on its way`,
        html: layout({
          brand: s.brandName,
          title: "Your order has shipped",
          body: `<p>Good news, ${esc(first(o.customer_name))} — order <b>${esc(o.order_number)}</b> is on its way. Expected delivery: ${esc(s.deliveryDays)}.</p>`,
          cta: tracking ? { label: "Track shipment", href: tracking } : { label: "View your order", href: `/order/${o.id}` },
          footer: `${esc(s.legalName || s.brandName)} · ${esc(s.contactEmail)}`,
        }),
      });
      kickOutbox();
    } else {
      await requestFeedback(orderId);
    }
  } catch (err) {
    console.error("[order-notifications] status failed:", err);
  }
}

/**
 * Creates the private feedback link for a delivered order and schedules the email
 * (Settings → feedback delay, default 1 day after delivery). Idempotent.
 */
export async function requestFeedback(orderId: string): Promise<string | null> {
  const db = sql();
  const [row] = await db`
    INSERT INTO order_feedback (order_id) VALUES (${orderId})
    ON CONFLICT (order_id) DO UPDATE SET order_id = EXCLUDED.order_id
    RETURNING token, submitted_at`;
  if (!row || row.submitted_at) return row?.token ?? null;
  const data = await loadOrder(orderId);
  if (!data?.o.customer_email) return row.token;
  const s = await getSettings();
  const sendAfter = new Date(Date.now() + s.feedbackDelayDays * 86_400_000);
  const queued = await enqueueEmail(`feedback:${orderId}`, {
    to: data.o.customer_email,
    subject: `How do you like your ${s.brandName} order?`,
    html: layout({
      brand: s.brandName,
      title: `${first(data.o.customer_name)}, how did we do?`,
      body: `<p>Your order <b>${esc(data.o.order_number)}</b> was delivered. We'd love to know how it fits and feels — it takes 30 seconds and helps us (and other shoppers) a lot.</p>`,
      cta: { label: "Rate your order", href: `/feedback/${row.token}` },
      footer: `${esc(s.legalName || s.brandName)} · ${esc(s.contactEmail)}`,
    }),
    text: `How did we do? Rate your order ${data.o.order_number}: ${absoluteUrl(`/feedback/${row.token}`)}`,
  }, sendAfter);
  if (queued) await db`UPDATE order_feedback SET emailed_at = ${sendAfter} WHERE order_id = ${orderId}`;
  return row.token;
}

/** Ready-to-send WhatsApp message with the feedback link, for the admin's "Send on WhatsApp" button. */
export async function feedbackWhatsappLink(orderId: string): Promise<string | null> {
  const token = await requestFeedback(orderId);
  const data = await loadOrder(orderId);
  if (!token || !data) return null;
  const s = await getSettings();
  return whatsappLink(data.o.customer_phone,
    `Hi ${first(data.o.customer_name)}, thank you for shopping with ${s.brandName}! 💕 How do you like your order ${data.o.order_number}? Please share quick feedback here: ${absoluteUrl(`/feedback/${token}`)}`);
}
