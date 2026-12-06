import Link from "next/link";
import { sql } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { releaseExpiredReservations } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { STATUS_LABEL, type OrderStatus } from "@/lib/types";
import { StatusBadge } from "@/components/admin/status-badge";

export default async function Dashboard() {
  await releaseExpiredReservations().catch(() => 0);
  const s = await getSettings();
  const db = sql();
  const [[stats], recent, low, [counts]] = await Promise.all([
    db`SELECT
        coalesce(sum(total) FILTER (WHERE created_at > now() - interval '30 days' AND status NOT IN ('cancelled','pending_payment','refunded')), 0)::bigint AS revenue30,
        count(*) FILTER (WHERE created_at > now() - interval '30 days' AND status NOT IN ('cancelled','pending_payment'))::int AS orders30,
        count(*) FILTER (WHERE status IN ('placed','confirmed','packed','payment_review'))::int AS to_fulfil,
        count(*) FILTER (WHERE created_at::date = current_date AND status <> 'pending_payment')::int AS today
      FROM orders`,
    db`SELECT id, order_number, customer_name, total, status, created_at FROM orders WHERE status <> 'pending_payment' ORDER BY created_at DESC LIMIT 8`,
    db`SELECT p.id, p.name, v.size, v.color, v.stock FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE p.status = 'published' AND v.is_active AND v.stock <= ${s.lowStockThreshold} ORDER BY v.stock, p.name LIMIT 12`,
    db`SELECT count(*) FILTER (WHERE status = 'published')::int AS live, count(*) FILTER (WHERE status = 'draft')::int AS drafts FROM products`,
  ]);

  const cards = [
    ["Revenue (30 days)", formatINR(Number(stats.revenue30))],
    ["Orders (30 days)", String(stats.orders30)],
    ["To fulfil", String(stats.to_fulfil)],
    ["Live products", `${counts.live}${counts.drafts ? ` · ${counts.drafts} draft` : ""}`],
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl text-wine">Dashboard</h1>
        <Link href="/admin/products/new" className="btn-primary">+ Add product</Link>
      </div>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(([k, v]) => (
          <div key={k} className="card-admin"><dt className="text-xs uppercase tracking-widest text-muted">{k}</dt><dd className="mt-2 text-2xl font-semibold">{v}</dd></div>
        ))}
      </dl>
      {counts.live === 0 && (
        <div className="card-admin border-plum/40 bg-sand/40">
          <h2 className="font-semibold">Get your store ready in 3 steps</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
            <li><Link href="/admin/categories" className="underline">Create categories</Link> (e.g. Bras, Panties, Sleepwear) and add their size charts.</li>
            <li><Link href="/admin/products/new" className="underline">Add a product</Link>: upload photos, set price, sizes & stock, then choose “Published”.</li>
            <li><Link href="/admin/settings" className="underline">Update settings</Link>: your homepage text, contact details, shipping & COD.</li>
          </ol>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="card-admin">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Recent orders</h2><Link href="/admin/orders" className="text-sm underline">All orders</Link></div>
          {recent.length === 0 ? <p className="mt-4 text-sm text-muted">No orders yet.</p> : (
            <ul className="mt-4 divide-y divide-line text-sm">
              {recent.map((o) => (
                <li key={o.id}><Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-plum">
                  <span className="min-w-0"><span className="font-medium">{o.order_number}</span> <span className="text-muted">· {o.customer_name}</span></span>
                  <span className="flex shrink-0 items-center gap-3"><StatusBadge status={o.status as OrderStatus} label={STATUS_LABEL[o.status as OrderStatus]} /><span>{formatINR(o.total)}</span></span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
        <section className="card-admin">
          <h2 className="font-semibold">Low stock</h2>
          {low.length === 0 ? <p className="mt-4 text-sm text-muted">All sizes are well stocked.</p> : (
            <ul className="mt-4 divide-y divide-line text-sm">
              {low.map((v, i) => (
                <li key={i}><Link href={`/admin/products/${v.id}`} className="flex justify-between gap-3 py-2.5 hover:text-plum">
                  <span>{v.name} <span className="text-muted">— {v.size}{v.color ? `, ${v.color}` : ""}</span></span>
                  <span className={v.stock === 0 ? "font-semibold text-danger" : "text-plum"}>{v.stock === 0 ? "Sold out" : `${v.stock} left`}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
