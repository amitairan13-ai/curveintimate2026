import "server-only";
import { sql } from "./db";
import type { Category, ProductCard, ProductDetail, ProductImage, SizeGuide, Spec, Variant } from "./types";

/** Size order used for display; unknown sizes keep their admin-defined order after these. */
const SIZE_RANK = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "5XL", "6XL", "FREE"];
export function sizeSort(a: string, b: string) {
  const ia = SIZE_RANK.indexOf(a.toUpperCase());
  const ib = SIZE_RANK.indexOf(b.toUpperCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  // Bra sizes like 32B, 34C: band then cup
  const ma = a.match(/^(\d+)([A-Z]*)$/i);
  const mb = b.match(/^(\d+)([A-Z]*)$/i);
  if (ma && mb) return Number(ma[1]) - Number(mb[1]) || ma[2].localeCompare(mb[2]);
  return a.localeCompare(b, undefined, { numeric: true });
}

function parseSizeGuide(v: unknown): SizeGuide | null {
  if (!v || typeof v !== "object") return null;
  const g = v as Partial<SizeGuide>;
  if (!Array.isArray(g.columns) || !Array.isArray(g.rows) || g.columns.length === 0) return null;
  return {
    unit: typeof g.unit === "string" ? g.unit : "cm",
    columns: g.columns.map(String),
    rows: g.rows.filter(Array.isArray).map((r) => r.map(String)),
    notes: typeof g.notes === "string" ? g.notes : "",
  };
}

function toCategory(r: Record<string, unknown>): Category {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: String(r.description ?? ""),
    image_url: (r.image_url as string) ?? null,
    sort_order: Number(r.sort_order ?? 0),
    is_active: Boolean(r.is_active),
    size_guide: parseSizeGuide(r.size_guide),
  };
}

export async function listCategories(opts: { activeOnly?: boolean } = {}): Promise<Category[]> {
  const rows = opts.activeOnly
    ? await sql()`SELECT * FROM categories WHERE is_active ORDER BY sort_order, name`
    : await sql()`SELECT * FROM categories ORDER BY sort_order, name`;
  return rows.map(toCategory);
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const rows = await sql()`SELECT * FROM categories WHERE slug = ${slug} AND is_active`;
  return rows[0] ? toCategory(rows[0]) : null;
}

export type ListingFilters = {
  categoryId?: string;
  q?: string;
  sizes?: string[];
  colors?: string[];
  minPrice?: number; // paise
  maxPrice?: number; // paise
  sort?: "featured" | "newest" | "price-asc" | "price-desc";
  featuredOnly?: boolean;
  newOnly?: boolean;
  limit?: number;
  offset?: number;
};

export const SORTS = { featured: "Featured", newest: "Newest", "price-asc": "Price: low to high", "price-desc": "Price: high to low" } as const;

export async function listProducts(f: ListingFilters = {}): Promise<{ items: ProductCard[]; total: number }> {
  const db = sql();
  const limit = Math.min(Math.max(f.limit ?? 24, 1), 96);
  const offset = Math.max(f.offset ?? 0, 0);
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);

  // Each search word must match somewhere (name, description, fabric, keywords or category).
  const searchClause = words.reduce((acc, w) => {
    const like = `%${w.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
    return db`${acc} AND (lower(p.name) LIKE ${like} OR lower(p.description) LIKE ${like} OR lower(p.fabric) LIKE ${like}
      OR lower(array_to_string(p.tags, ' ')) LIKE ${like} OR lower(coalesce(c.name, '')) LIKE ${like})`;
  }, db``);

  const where = db`
    p.status = 'published'
    ${f.categoryId ? db`AND p.category_id = ${f.categoryId}` : db``}
    ${f.featuredOnly ? db`AND p.is_featured` : db``}
    ${f.newOnly ? db`AND p.is_new` : db``}
    ${f.minPrice != null ? db`AND p.price >= ${f.minPrice}` : db``}
    ${f.maxPrice != null ? db`AND p.price <= ${f.maxPrice}` : db``}
    ${f.sizes?.length ? db`AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.stock > 0 AND v.size = ANY(${f.sizes}))` : db``}
    ${f.colors?.length ? db`AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND lower(v.color) = ANY(${f.colors.map((c) => c.toLowerCase())}))` : db``}
    ${searchClause}
  `;

  const order =
    f.sort === "price-asc" ? db`p.price ASC, p.created_at DESC`
    : f.sort === "price-desc" ? db`p.price DESC, p.created_at DESC`
    : f.sort === "newest" ? db`coalesce(p.published_at, p.created_at) DESC`
    : db`p.is_featured DESC, p.sort_order ASC, coalesce(p.published_at, p.created_at) DESC`;

  const rows = await db`
    SELECT p.id, p.slug, p.name, p.price, p.mrp, p.is_new,
      (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image,
      (SELECT alt FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_alt,
      (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order OFFSET 1 LIMIT 1) AS hover_image,
      coalesce((SELECT json_agg(json_build_object('size', v.size, 'color', v.color, 'hex', v.color_hex, 'stock', v.stock) ORDER BY v.sort_order)
        FROM product_variants v WHERE v.product_id = p.id AND v.is_active), '[]') AS variants,
      count(*) OVER()::int AS total
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${where}
    ORDER BY ${order}
    LIMIT ${limit} OFFSET ${offset}`;

  const items: ProductCard[] = rows.map((r) => {
    const vs = (r.variants as { size: string; color: string; hex: string | null; stock: number }[]) ?? [];
    const sizes = [...new Set(vs.map((v) => v.size))].sort(sizeSort);
    const inStock = [...new Set(vs.filter((v) => v.stock > 0).map((v) => v.size))].sort(sizeSort);
    const colors = new Map<string, string | null>();
    for (const v of vs) if (v.color && !colors.has(v.color)) colors.set(v.color, v.hex);
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      price: r.price,
      mrp: r.mrp,
      is_new: r.is_new,
      image: r.image,
      image_alt: r.image_alt,
      hover_image: r.hover_image,
      sizes,
      in_stock_sizes: inStock,
      colors: [...colors].map(([name, hex]) => ({ name, hex })),
    };
  });
  return { items, total: rows[0]?.total ?? 0 };
}

/** Facet values that actually exist in published stock, so filters never lead to empty results. */
export async function listingFacets(categoryId?: string) {
  const db = sql();
  const rows = await db<{ size: string; color: string; color_hex: string | null }[]>`
    SELECT DISTINCT v.size, v.color, v.color_hex
    FROM product_variants v JOIN products p ON p.id = v.product_id
    WHERE p.status = 'published' AND v.is_active
    ${categoryId ? db`AND p.category_id = ${categoryId}` : db``}`;
  const sizes = [...new Set(rows.map((r) => r.size))].sort(sizeSort);
  const colors = new Map<string, string | null>();
  for (const r of rows) if (r.color && !colors.has(r.color.toLowerCase())) colors.set(r.color.toLowerCase(), r.color_hex);
  return { sizes, colors: [...colors].map(([name, hex]) => ({ name, hex })) };
}

export async function getProduct(slugOrId: { slug?: string; id?: string }, opts: { includeUnpublished?: boolean } = {}): Promise<ProductDetail | null> {
  const db = sql();
  const rows = await db`
    SELECT p.*, row_to_json(c.*) AS category
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${slugOrId.id ? db`p.id = ${slugOrId.id}` : db`p.slug = ${slugOrId.slug ?? ""}`}
    ${opts.includeUnpublished ? db`` : db`AND p.status = 'published'`}`;
  const p = rows[0];
  if (!p) return null;
  const [images, variants] = await Promise.all([
    db<ProductImage[]>`SELECT id, url, alt, color, width, height, sort_order FROM product_images WHERE product_id = ${p.id} ORDER BY sort_order`,
    db<Variant[]>`SELECT id, sku, size, color, color_hex, stock, sort_order, is_active FROM product_variants WHERE product_id = ${p.id} ORDER BY sort_order`,
  ]);
  const specs: Spec[] = Array.isArray(p.specs) ? (p.specs as Spec[]).filter((s) => s && s.label && s.value) : [];
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    fabric: p.fabric,
    care: p.care,
    fit_notes: p.fit_notes,
    model_info: p.model_info,
    specs,
    price: p.price,
    mrp: p.mrp,
    status: p.status,
    is_featured: p.is_featured,
    is_new: p.is_new,
    tags: p.tags ?? [],
    seo_title: p.seo_title,
    seo_description: p.seo_description,
    category: p.category ? toCategory(p.category) : null,
    images: [...images],
    variants: [...variants],
  };
}

export async function getPage(slug: string): Promise<{ slug: string; title: string; body: string; updated_at: Date } | null> {
  const rows = await sql()`SELECT slug, title, body, updated_at FROM pages WHERE slug = ${slug}`;
  return (rows[0] as { slug: string; title: string; body: string; updated_at: Date }) ?? null;
}
