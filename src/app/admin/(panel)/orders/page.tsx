import Link from "next/link";
import { StatusBadge } from "@/components/admin/status-badge";
import { sql } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { releaseExpiredReservations } from "@/lib/orders";
import { ORDER_STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/types";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await releaseExpiredReservations().catch(() => 0);
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (ORDER_STATUSES as readonly string[]).includes(sp.status) ? sp.status : "";
  const view = status || (sp.status === "all" ? "all" : "open");
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const db = sql();
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await db`
    SELECT o.id, o.order_number, o.customer_name, o.customer_phone, o.city, o.total, o.status, o.payment_method, o.payment_status, o.created_at,
      (SELECT sum(quantity) FROM order_items WHERE order_id = o.id)::int AS items
    FROM orders o
    WHERE true
    ${view === "open" ? db`AND o.status IN ('placed','confirmed','packed','payment_review','return_requested')` : view === "all" ? db`AND o.status <> 'pending_payment'` : db`AND o.status = ${status}`}
    ${q ? db`AND (lower(o.order_number) LIKE ${like} OR lower(o.customer_name) LIKE ${like} OR o.customer_phone LIKE ${like} OR lower(o.customer_email) LIKE ${like})` : db``}
    ORDER BY o.created_at DESC LIMIT 200`;
  const tabs: [string, string][] = [["open", "To fulfil"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["all", "All"]];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl text-wine">Orders</h1>
        <a href="/api/admin/orders-export" className="btn-secondary" download>Export CSV</a>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1 text-sm">
          {tabs.map(([v, l]) => <Link key={v} href={v === "open" ? "/admin/orders" : `/admin/orders?status=${v}`} className={`rounded px-3 py-1.5 ${view === v ? "bg-ink text-white" : "hover:bg-sand"}`}>{l}</Link>)}
        </nav>
        <form className="flex gap-2">
          <input type="hidden" name="status" value={view === "open" ? "" : view} />
          <input name="q" defaultValue={q} placeholder="Order no., name, phone" className="input !min-h-10 !py-1.5" />
          <button className="btn-secondary !min-h-10 !py-1.5">Search</button>
        </form>
      </div>
      {rows.length === 0 ? <div className="card-admin py-14 text-center text-muted">No orders here.</div> : (
        <div className="card-admin overflow-x-auto !p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-4">Order</th><th className="p-4">Customer</th><th className="p-4">Status</th><th className="p-4">Payment</th><th className="p-4 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-ivory/60">
                  <td className="p-4"><Link href={`/admin/orders/${o.id}`} className="font-medium hover:text-plum">{o.order_number}</Link>
                    <span className="block text-xs text-muted">{new Date(o.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</span></td>
                  <td className="p-4">{o.customer_name}<span className="block text-xs text-muted">{o.city} · {o.items} item(s)</span></td>
                  <td className="p-4"><StatusBadge status={o.status as OrderStatus} label={STATUS_LABEL[o.status as OrderStatus]} /></td>
                  <td className="p-4 text-xs">{o.payment_method === "cod" ? "COD" : "Online"} · <span className={o.payment_status === "paid" ? "text-success" : ""}>{o.payment_status}</span></td>
                  <td className="p-4 text-right font-medium">{formatINR(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
