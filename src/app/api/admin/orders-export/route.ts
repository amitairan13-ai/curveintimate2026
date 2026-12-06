import { getAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

function csv(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  const rows = await sql()`
    SELECT o.order_number, o.created_at, o.status, o.payment_method, o.payment_status, o.customer_name, o.customer_email, o.customer_phone,
      o.address_line1, o.address_line2, o.city, o.state, o.pincode, o.subtotal, o.shipping_fee, o.cod_fee, o.total,
      string_agg(oi.name || ' [' || oi.sku || '] ' || oi.size || ' x' || oi.quantity, '; ') AS items
    FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status <> 'pending_payment'
    GROUP BY o.id ORDER BY o.created_at DESC LIMIT 10000`;
  const head = ["Order", "Date", "Status", "Payment method", "Payment status", "Name", "Email", "Phone", "Address 1", "Address 2", "City", "State", "PIN", "Subtotal", "Shipping", "COD fee", "Total", "Items"];
  const lines = rows.map((r) => [r.order_number, new Date(r.created_at).toISOString(), r.status, r.payment_method, r.payment_status, r.customer_name, r.customer_email, r.customer_phone,
    r.address_line1, r.address_line2, r.city, r.state, r.pincode, r.subtotal / 100, r.shipping_fee / 100, r.cod_fee / 100, r.total / 100, r.items].map(csv).join(","));
  return new Response("﻿" + [head.join(","), ...lines].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="orders-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
