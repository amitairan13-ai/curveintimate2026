import "server-only";
import { sql } from "./db";
import { slugify } from "./slug";
import type { ProductInput } from "./product-input";

export class SaveError extends Error {
  constructor(message: string, public field?: string) { super(message); }
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "product";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const rows = await sql()`SELECT id FROM products WHERE slug = ${candidate} ${excludeId ? sql()`AND id <> ${excludeId}` : sql()``}`;
    if (!rows.length) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** Creates or updates a product with its photos and variants in a single transaction. */
export type SavedVariant = { id: string; sku: string; size: string; color: string; colorHex: string | null; stock: number; isActive: boolean };

type SaveInput = Omit<ProductInput, "variants" | "sizeGuide" | "videoUrl"> & {
  sizeGuide?: ProductInput["sizeGuide"];
  videoUrl?: string;
  variants: (Omit<ProductInput["variants"][number], "stockBase"> & { stockBase?: number | null })[];
};

export async function saveProduct(p: SaveInput): Promise<{ id: string; slug: string; variants: SavedVariant[]; stockAdjusted: boolean }> {
  const db = sql();
  const slug = p.slug ? p.slug : await uniqueSlug(p.name, p.id);
  if (p.slug) {
    const clash = await db`SELECT id FROM products WHERE slug = ${slug} ${p.id ? db`AND id <> ${p.id}` : db``}`;
    if (clash.length) throw new SaveError("Another product already uses this web address (slug)", "slug");
  }
  const skus = p.variants.map((v) => v.sku);
  if (skus.length) {
    const clash = await db`SELECT sku FROM product_variants WHERE sku = ANY(${skus}) ${p.id ? db`AND product_id <> ${p.id}` : db``}`;
    if (clash.length) throw new SaveError(`SKU ${clash[0].sku} is already used by another product`, "variants");
  }
  const specs = p.specs.filter((s) => s.label && s.value);

  return db.begin(async (tx) => {
    const values = {
      slug, name: p.name, category_id: p.categoryId, description: p.description, fabric: p.fabric, care: p.care,
      fit_notes: p.fitNotes, model_info: p.modelInfo, price: p.price, mrp: p.mrp, status: p.status,
      is_featured: p.isFeatured, is_new: p.isNew, tags: p.tags, seo_title: p.seoTitle, seo_description: p.seoDescription,
      video_url: p.videoUrl ?? "",
    };
    const guide = p.sizeGuide ? tx.json(p.sizeGuide) : null;
    let id = p.id;
    if (id) {
      const res = await tx`UPDATE products SET ${tx(values)}, specs = ${tx.json(specs)}, size_guide = ${guide}, updated_at = now(),
          published_at = CASE WHEN ${p.status} = 'published' THEN coalesce(published_at, now()) ELSE published_at END
        WHERE id = ${id} RETURNING id`;
      if (!res.length) throw new SaveError("This product no longer exists");
    } else {
      const [row] = await tx`INSERT INTO products ${tx(values)} RETURNING id`;
      id = row.id as string;
      await tx`UPDATE products SET specs = ${tx.json(specs)}, size_guide = ${guide}, published_at = CASE WHEN status = 'published' THEN now() END WHERE id = ${id}`;
    }

    await tx`DELETE FROM product_images WHERE product_id = ${id}`;
    for (const [i, img] of p.images.entries()) {
      await tx`INSERT INTO product_images (product_id, url, alt, color, width, height, sort_order)
        VALUES (${id}, ${img.url}, ${img.alt || p.name}, ${img.color || null}, ${img.width}, ${img.height}, ${i})`;
    }

    // Variants: update in place (keeps ids stable for carts & order history), insert new, remove dropped.
    const existing = await tx<{ id: string; size: string; color: string }[]>`SELECT id, size, color FROM product_variants WHERE product_id = ${id}`;
    const keyOf = (size: string, color: string) => `${size.toLowerCase()}|${color.toLowerCase()}`;
    const byKey = new Map(existing.map((v) => [keyOf(v.size, v.color), v.id]));
    const keep = new Set<string>();
    let stockAdjusted = false;
    // Park SKU/size first so renaming or swapping between variants never trips the unique indexes mid-update.
    await tx`UPDATE product_variants SET sku = 'TMP-' || id::text, size = 'TMP-' || id::text WHERE product_id = ${id}`;
    for (const [i, v] of p.variants.entries()) {
      const match = (v.id && existing.find((e) => e.id === v.id)?.id) || byKey.get(keyOf(v.size, v.color));
      if (match) {
        keep.add(match);
        // With a baseline, apply the owner's change on top of live stock (sales since opening stay counted).
        const [row] = await tx<{ stock: number }[]>`UPDATE product_variants SET sku = ${v.sku}, size = ${v.size}, color = ${v.color}, color_hex = ${v.colorHex},
          stock = ${v.stockBase != null ? tx`GREATEST(0, stock + ${v.stock - v.stockBase})` : tx`${v.stock}`},
          is_active = ${v.isActive}, sort_order = ${i} WHERE id = ${match} RETURNING stock`;
        if (row.stock !== v.stock) stockAdjusted = true;
      } else {
        const [row] = await tx`INSERT INTO product_variants (product_id, sku, size, color, color_hex, stock, is_active, sort_order)
          VALUES (${id}, ${v.sku}, ${v.size}, ${v.color}, ${v.colorHex}, ${v.stock}, ${v.isActive}, ${i}) RETURNING id`;
        keep.add(row.id);
      }
    }
    const drop = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
    if (drop.length) await tx`DELETE FROM product_variants WHERE id = ANY(${drop}::uuid[])`;

    const variants = await tx<SavedVariant[]>`SELECT id, sku, size, color, color_hex AS "colorHex", stock, is_active AS "isActive"
      FROM product_variants WHERE product_id = ${id} ORDER BY sort_order`;
    return { id: id!, slug, variants, stockAdjusted };
  });
}
