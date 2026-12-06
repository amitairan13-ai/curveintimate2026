import Image from "next/image";
import Link from "next/link";
import { sql } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { StatusBadge } from "@/components/admin/status-badge";
import { ProductRowActions } from "@/components/admin/product-row-actions";

export const metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const status = typeof sp.status === "string" && ["draft", "published", "archived"].includes(sp.status) ? sp.status : "";
  const db = sql();
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await db`
    SELECT p.id, p.name, p.slug, p.price, p.status, p.updated_at, c.name AS category,
      (SELECT url FROM product_images WHERE product_id = p.id ORDER BY sort_order LIMIT 1) AS image,
      coalesce((SELECT sum(stock) FROM product_variants WHERE product_id = p.id AND is_active), 0)::int AS stock,
      (SELECT count(*) FROM product_variants WHERE product_id = p.id AND is_active)::int AS variants
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE true
    ${status ? db`AND p.status = ${status}` : db`AND p.status <> 'archived'`}
    ${q ? db`AND (lower(p.name) LIKE ${like} OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND lower(v.sku) LIKE ${like}))` : db``}
    ORDER BY p.updated_at DESC LIMIT 200`;

  const tabs = [["", "Active"], ["published", "Live"], ["draft", "Drafts"], ["archived", "Archived"]];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl text-wine">Products</h1>
        <Link href="/admin/products/new" className="btn-primary">+ Add product</Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1 text-sm">
          {tabs.map(([v, l]) => (
            <Link key={v} href={v ? `/admin/products?status=${v}` : "/admin/products"} className={`rounded px-3 py-1.5 ${status === v ? "bg-ink text-white" : "hover:bg-sand"}`}>{l}</Link>
          ))}
        </nav>
        <form className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={q} placeholder="Search name or SKU" className="input !min-h-10 !py-1.5" />
          <button className="btn-secondary !min-h-10 !py-1.5">Search</button>
        </form>
      </div>
      {rows.length === 0 ? (
        <div className="card-admin py-16 text-center">
          <p className="text-muted">{q ? "No products match your search." : "No products here yet."}</p>
          <Link href="/admin/products/new" className="btn-primary mt-6">Add your first product</Link>
        </div>
      ) : (
        <div className="card-admin overflow-x-auto !p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-4">Product</th><th className="p-4">Status</th><th className="p-4">Price</th><th className="p-4">Stock</th><th className="p-4 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-ivory/60">
                  <td className="p-4">
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                      <span className="relative h-14 w-11 shrink-0 overflow-hidden bg-sand">{p.image && <Image src={p.image} alt="" fill sizes="44px" className="object-cover" />}</span>
                      <span><span className="font-medium hover:text-plum">{p.name}</span><span className="block text-xs text-muted">{p.category ?? "No category"} · {p.variants} variant{p.variants === 1 ? "" : "s"}</span></span>
                    </Link>
                  </td>
                  <td className="p-4"><StatusBadge status={p.status} label={p.status === "published" ? "Live" : p.status} /></td>
                  <td className="p-4">{formatINR(p.price)}</td>
                  <td className={`p-4 ${p.stock === 0 ? "font-medium text-danger" : ""}`}>{p.stock === 0 ? "Out of stock" : p.stock}</td>
                  <td className="p-4"><ProductRowActions id={p.id} slug={p.slug} status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
