import { listCustomers } from "@/lib/admin-customers";
import { getAdmin } from "@/lib/auth";

function csv(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  if (admin.role !== "owner") return new Response("Only the store owner can download contact lists.", { status: 403 });
  const rows = await listCustomers("", 50_000);
  const head = ["Name", "Email", "Phone", "Address 1", "Address 2", "City", "State", "PIN", "Joined", "Last sign-in", "Orders", "Total spent"];
  const lines = rows.map((r) => [r.name, r.email, r.phone, r.address1, r.address2, r.city, r.state, r.pincode,
    new Date(r.created_at).toISOString().slice(0, 10), r.last_login_at ? new Date(r.last_login_at).toISOString().slice(0, 10) : "", r.orders, r.spent / 100].map(csv).join(","));
  return new Response("﻿" + [head.join(","), ...lines].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
