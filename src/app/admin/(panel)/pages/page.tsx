import Link from "next/link";
import { sql } from "@/lib/db";

export const metadata = { title: "Pages" };

export default async function PagesList() {
  const pages = await sql()`SELECT slug, title, updated_at FROM pages ORDER BY title`;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="font-serif text-4xl text-wine">Pages</h1><Link href="/admin/pages/new" className="btn-primary">+ New page</Link></div>
      <p className="text-sm text-muted">Policies and information pages linked in your store footer. Edit the text any time — changes go live on save.</p>
      <ul className="card-admin divide-y divide-line !p-0">
        {pages.map((p) => (
          <li key={p.slug}><Link href={`/admin/pages/${p.slug}`} className="flex items-center justify-between p-4 hover:bg-ivory/60"><span><span className="font-medium">{p.title}</span><span className="block text-xs text-muted">/pages/{p.slug}</span></span><span className="text-xs text-muted">Updated {new Date(p.updated_at).toLocaleDateString("en-IN")}</span></Link></li>
        ))}
        {pages.length === 0 && <li className="p-6 text-center text-muted">No pages yet.</li>}
      </ul>
    </div>
  );
}
