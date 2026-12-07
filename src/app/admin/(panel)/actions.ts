"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { saveProduct, SaveError } from "@/lib/admin-products";
import { audit } from "@/lib/audit";
import { changePassword, destroySession, requireAdmin, requireOwner, getAdmin } from "@/lib/auth";
import { addStaff, removeStaff, TeamError } from "@/lib/team";
import { sql } from "@/lib/db";
import { ReopenStockError, updateOrderStatus } from "@/lib/orders";
import { productInputSchema } from "@/lib/product-input";
import { saveSettings, saveStoreSizeGuide, settingsSchema } from "@/lib/settings";
import { sizeGuideSchema } from "@/lib/size-guide";
import { slugify } from "@/lib/slug";
import { ORDER_STATUSES } from "@/lib/types";

export type ActionResult = { ok: true; message?: string; id?: string; variants?: import("@/lib/admin-products").SavedVariant[] } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function zodErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

function refreshStore() {
  // Storefront pages are rendered per request, but this also clears any router cache.
  revalidatePath("/", "layout");
}

export async function logoutAction() {
  await destroySession();
  redirect("/admin/login");
}

/* ---------------- Products ---------------- */

export async function saveProductAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = productInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = zodErrors(parsed.error);
    return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please fix the highlighted fields.", fieldErrors };
  }
  try {
    const res = await saveProduct(parsed.data);
    await audit(admin.email, parsed.data.id ? "product.update" : "product.create", "product", res.id, { name: parsed.data.name, status: parsed.data.status, price: parsed.data.price });
    refreshStore();
    const base = parsed.data.status === "published" ? "Saved — live on your store." : "Saved as draft.";
    return {
      ok: true, id: res.id, variants: res.variants,
      message: res.stockAdjusted ? `${base} Stock was adjusted for orders placed while you were editing.` : base,
    };
  } catch (err) {
    if (err instanceof SaveError) return { ok: false, error: err.message, fieldErrors: err.field ? { [err.field]: err.message } : undefined };
    console.error("[saveProduct]", err);
    return { ok: false, error: "Couldn't save right now. Your changes are still here — please try again." };
  }
}

export async function setProductStatusAction(id: string, status: "draft" | "published" | "archived"): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!z.string().uuid().safeParse(id).success || !["draft", "published", "archived"].includes(status)) return { ok: false, error: "Invalid request" };
  if (status === "published") {
    const [p] = await sql()`SELECT
      (SELECT count(*) FROM product_images WHERE product_id = ${id})::int AS images,
      (SELECT count(*) FROM product_variants WHERE product_id = ${id} AND is_active)::int AS variants,
      (SELECT category_id FROM products WHERE id = ${id}) AS category_id`;
    if (!p.images || !p.variants || !p.category_id) return { ok: false, error: "Add a photo, a category and at least one size before publishing. Open the product to complete it." };
  }
  await sql()`UPDATE products SET status = ${status}, updated_at = now(), published_at = CASE WHEN ${status} = 'published' THEN coalesce(published_at, now()) ELSE published_at END WHERE id = ${id}`;
  await audit(admin.email, `product.${status}`, "product", id);
  refreshStore();
  return { ok: true, message: status === "published" ? "Product is live." : status === "archived" ? "Product archived (hidden from store)." : "Product moved to drafts." };
}

export async function duplicateProductAction(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid request" };
  const newId = await sql().begin(async (tx) => {
    const [p] = await tx`SELECT * FROM products WHERE id = ${id}`;
    if (!p) return null;
    const suffix = Date.now().toString(36).slice(-4);
    const [n] = await tx`INSERT INTO products (slug, name, category_id, description, fabric, care, fit_notes, model_info, specs, price, mrp, status, tags, seo_title, seo_description)
      VALUES (${`${p.slug}-copy-${suffix}`}, ${p.name + " (copy)"}, ${p.category_id}, ${p.description}, ${p.fabric}, ${p.care}, ${p.fit_notes}, ${p.model_info}, ${tx.json(p.specs)}, ${p.price}, ${p.mrp}, 'draft', ${p.tags}, '', '')
      RETURNING id`;
    await tx`INSERT INTO product_images (product_id, url, alt, color, width, height, sort_order) SELECT ${n.id}, url, alt, color, width, height, sort_order FROM product_images WHERE product_id = ${id}`;
    await tx`INSERT INTO product_variants (product_id, sku, size, color, color_hex, stock, sort_order, is_active)
      SELECT ${n.id}, sku || '-C' || ${suffix.toUpperCase()}, size, color, color_hex, 0, sort_order, is_active FROM product_variants WHERE product_id = ${id}`;
    return n.id as string;
  });
  if (!newId) return { ok: false, error: "Product not found" };
  await audit(admin.email, "product.duplicate", "product", newId, { from: id });
  redirect(`/admin/products/${newId}`);
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid request" };
  const [{ n }] = await sql()`SELECT count(*)::int AS n FROM order_items WHERE product_id = ${id}`;
  if (n > 0) {
    await sql()`UPDATE products SET status = 'archived', updated_at = now() WHERE id = ${id}`;
    await audit(admin.email, "product.archive", "product", id, { reason: "has orders" });
    refreshStore();
    return { ok: true, message: "This product has orders, so it was archived instead of deleted (order history is kept)." };
  }
  await sql()`DELETE FROM products WHERE id = ${id}`;
  await audit(admin.email, "product.delete", "product", id);
  refreshStore();
  return { ok: true, message: "Product deleted." };
}

/* ---------------- Categories ---------------- */



const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Name is required").max(120),
  slug: z.string().trim().max(80).optional().default(""),
  description: z.string().trim().max(1000).default(""),
  imageUrl: z.string().trim().max(600).nullable().default(null),
  sortOrder: z.number().int().min(-1000).max(1000).default(0),
  isActive: z.boolean().default(true),
  sizeGuide: sizeGuideSchema.default(null),
});

export async function saveCategoryAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) { const fe = zodErrors(parsed.error); return { ok: false, error: Object.values(fe)[0], fieldErrors: fe }; }
  const c = parsed.data;
  const slug = slugify(c.slug || c.name);
  if (!slug) return { ok: false, error: "Please use a name with letters or numbers", fieldErrors: { name: "Invalid name" } };
  const guide = c.sizeGuide; // already tidied by sizeGuideSchema; null when empty
  try {
    const values = { name: c.name, slug, description: c.description, image_url: c.imageUrl || null, sort_order: c.sortOrder, is_active: c.isActive };
    let id = c.id;
    if (id) await sql()`UPDATE categories SET ${sql()(values)}, size_guide = ${guide ? sql().json(guide) : null}, updated_at = now() WHERE id = ${id}`;
    else id = (await sql()`INSERT INTO categories ${sql()(values)} RETURNING id`)[0].id;
    if (!c.id) await sql()`UPDATE categories SET size_guide = ${guide ? sql().json(guide) : null} WHERE id = ${id!}`;
    await audit(admin.email, c.id ? "category.update" : "category.create", "category", id!, { name: c.name });
    refreshStore();
    return { ok: true, id, message: "Category saved." };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { ok: false, error: "Another category already uses this name / web address.", fieldErrors: { slug: "Already in use" } };
    console.error("[saveCategory]", err);
    return { ok: false, error: "Couldn't save right now. Please try again." };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid request" };
  const [{ n }] = await sql()`SELECT count(*)::int AS n FROM products WHERE category_id = ${id} AND status <> 'archived'`;
  if (n > 0) return { ok: false, error: `${n} product(s) still use this category. Move them first, or hide the category instead.` };
  await sql()`DELETE FROM categories WHERE id = ${id}`;
  await audit(admin.email, "category.delete", "category", id);
  refreshStore();
  return { ok: true, message: "Category deleted." };
}

/* ---------------- Orders ---------------- */

const orderUpdateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).default(""),
  trackingUrl: z.string().trim().max(500).refine((u) => u === "" || /^https?:\/\//.test(u), "Tracking link must start with https://").default(""),
  paymentStatus: z.enum(["pending", "paid", "failed", "refunded"]).optional(),
  internalNote: z.string().trim().max(2000).optional(),
});

export async function updateOrderAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = orderUpdateSchema.safeParse(raw);
  if (!parsed.success) { const fe = zodErrors(parsed.error); return { ok: false, error: Object.values(fe)[0], fieldErrors: fe }; }
  const o = parsed.data;
  try {
    await updateOrderStatus(o.id, o.status, admin.email, { note: o.note || undefined, trackingUrl: o.trackingUrl, paymentStatus: o.paymentStatus });
    if (o.internalNote !== undefined) await sql()`UPDATE orders SET internal_note = ${o.internalNote} WHERE id = ${o.id}`;
    await audit(admin.email, "order.update", "order", o.id, { status: o.status, paymentStatus: o.paymentStatus });
    revalidatePath(`/admin/orders/${o.id}`);
    return { ok: true, message: "Order updated." };
  } catch (err) {
    if (err instanceof ReopenStockError) return { ok: false, error: err.message };
    console.error("[updateOrder]", err);
    return { ok: false, error: "Couldn't update the order. Please try again." };
  }
}

/* ---------------- Settings & pages ---------------- */

export async function saveSettingsAction(raw: unknown): Promise<ActionResult> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Please log in again." };
  if (admin.role !== "owner") return { ok: false, error: "Only the store owner can change settings." };
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) { const fe = zodErrors(parsed.error); return { ok: false, error: Object.values(fe)[0] ?? "Invalid settings", fieldErrors: fe }; }
  await saveSettings(parsed.data);
  await audit(admin.email, "settings.update", "settings", "site");
  refreshStore();
  return { ok: true, message: "Settings saved — live now." };
}

const pageSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes").max(60),
  title: z.string().trim().min(1, "Title is required").max(120),
  body: z.string().max(50_000),
});

export async function savePageAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = pageSchema.safeParse(raw);
  if (!parsed.success) { const fe = zodErrors(parsed.error); return { ok: false, error: Object.values(fe)[0], fieldErrors: fe }; }
  const p = parsed.data;
  await sql()`INSERT INTO pages (slug, title, body) VALUES (${p.slug}, ${p.title}, ${p.body})
    ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, updated_at = now()`;
  await audit(admin.email, "page.save", "page", p.slug);
  refreshStore();
  return { ok: true, message: "Page saved — live now." };
}

export async function deletePageAction(slug: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (["about", "privacy", "terms", "returns", "shipping", "contact"].includes(slug)) return { ok: false, error: "This page is linked from the footer and checkout, so it can be edited but not deleted." };
  await sql()`DELETE FROM pages WHERE slug = ${slug}`;
  await audit(admin.email, "page.delete", "page", slug);
  refreshStore();
  return { ok: true, message: "Page deleted." };
}

export async function changePasswordAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = z.object({ current: z.string().min(1).max(200), next: z.string().min(10, "Use at least 10 characters").max(200), confirm: z.string() })
    .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Passwords don't match" }).safeParse(raw);
  if (!parsed.success) { const fe = zodErrors(parsed.error); return { ok: false, error: Object.values(fe)[0], fieldErrors: fe }; }
  const ok = await changePassword(admin.id, parsed.data.current, parsed.data.next);
  if (!ok) return { ok: false, error: "Current password is incorrect.", fieldErrors: { current: "Incorrect" } };
  await audit(admin.email, "admin.password_change", "admin", admin.id);
  return { ok: true, message: "Password changed. Other devices have been signed out." };
}

/* ---------------- Store-wide size chart ---------------- */

export async function saveStoreSizeChartAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = sizeGuideSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the chart" };
  try {
    await saveStoreSizeGuide(parsed.data);
    await audit(admin.email, "size_chart.update", "settings", "size_chart", {});
    refreshStore();
    return { ok: true, message: parsed.data ? "Size chart saved — it's live on the store." : "Store size chart removed." };
  } catch (err) {
    console.error("[saveStoreSizeChart]", err);
    return { ok: false, error: "Couldn't save the size chart. Please try again." };
  }
}

const staffSchema = z.object({ email: z.string().max(160), name: z.string().max(80).default(""), password: z.string().max(200) });

export async function addStaffAction(raw: unknown): Promise<ActionResult> {
  const admin = await requireOwner();
  const parsed = staffSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fill in email and password." };
  try {
    const m = await addStaff(parsed.data);
    await audit(admin.email, "team.add", "admin_user", m.email);
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/admin/team");
  return { ok: true, message: "Login created. Share the email and password with them privately — they can change the password under Account." };
}

export async function removeStaffAction(id: string): Promise<ActionResult> {
  const admin = await requireOwner();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Not found." };
  try {
    const email = await removeStaff(id, admin.id);
    await audit(admin.email, "team.remove", "admin_user", email);
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/admin/team");
  return { ok: true, message: "Removed — they are signed out." };
}
