import type { MetadataRoute } from "next";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const fixed: MetadataRoute.Sitemap = [{ url: `${base}/` }, { url: `${base}/shop` }, { url: `${base}/size-guide` }];
  try {
    const [products, cats, pages] = await Promise.all([
      sql()`SELECT slug, updated_at FROM products WHERE status = 'published'`,
      sql()`SELECT slug, updated_at FROM categories WHERE is_active`,
      sql()`SELECT slug, updated_at FROM pages`,
    ]);
    return [
      ...fixed,
      ...cats.map((c) => ({ url: `${base}/c/${c.slug}`, lastModified: c.updated_at })),
      ...products.map((p) => ({ url: `${base}/p/${p.slug}`, lastModified: p.updated_at })),
      ...pages.map((p) => ({ url: `${base}/pages/${p.slug}`, lastModified: p.updated_at })),
    ];
  } catch {
    return fixed;
  }
}
