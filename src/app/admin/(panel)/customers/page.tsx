import Link from "next/link";
import { customerCount, listCustomers } from "@/lib/admin-customers";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Customers" };

const date = (d: Date | null) => (d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }) : "—");

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const [rows, total] = await Promise.all([listCustomers(q), customerCount()]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-wine">Customers</h1>
          <p className="mt-1 text-sm text-muted">{total} account{total === 1 ? "" : "s"} · People who signed up on the store. Guest buyers’ details are on each order.</p>
        </div>
        <a href="/api/admin/customers-export" className="btn-secondary" download>Export CSV</a>
      </div>
      <form className="flex max-w-md gap-2">
        <input name="q" defaultValue={q} placeholder="Name, email or phone" className="input !min-h-10 !py-1.5" aria-label="Search customers" />
        <button className="btn-secondary !min-h-10 !py-1.5">Search</button>
      </form>
      {rows.length === 0 ? (
        <div className="card-admin py-14 text-center text-muted">{q ? "No customers match that search." : "No customer accounts yet. They appear here when someone signs up."}</div>
      ) : (
        <div className="card-admin overflow-x-auto !p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-4">Customer</th><th className="p-4">Phone</th><th className="p-4">Saved address</th><th className="p-4">Joined</th><th className="p-4 text-right">Orders</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => {
                const addr = [c.address1, c.address2, c.city, c.state, c.pincode].filter(Boolean).join(", ");
                return (
                  <tr key={c.id} className="align-top hover:bg-ivory/60">
                    <td className="p-4"><span className="font-medium">{c.name || "—"}</span><a href={`mailto:${c.email}`} className="block text-xs text-muted hover:text-plum">{c.email}</a></td>
                    <td className="p-4">{c.phone ? <a href={`tel:${c.phone}`} className="hover:text-plum">{c.phone}</a> : <span className="text-muted">—</span>}</td>
                    <td className="max-w-[280px] p-4 text-xs leading-5">{addr || <span className="text-muted">Not saved yet</span>}</td>
                    <td className="p-4 text-xs">{date(c.created_at)}<span className="block text-muted">Last sign-in {date(c.last_login_at)}</span></td>
                    <td className="p-4 text-right">
                      {c.orders > 0 ? (
                        <Link href={`/admin/orders?status=all&q=${encodeURIComponent(c.email)}`} className="font-medium hover:text-plum">{c.orders} · {formatINR(c.spent)}</Link>
                      ) : <span className="text-muted">0</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
