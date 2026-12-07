import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://ci:ci@localhost:5432/curveintimate_test";
process.env.DATABASE_URL = TEST_DB;

const { sql } = await import("@/lib/db");
const { placeOrder, releaseExpiredReservations, markOrderPaid, updateOrderStatus, CheckoutError, ReopenStockError } = await import("@/lib/orders");
const { saveProduct } = await import("@/lib/admin-products");
const { listProducts, listingFacets, getProduct } = await import("@/lib/catalog");

const customer = { name: "Asha Rao", email: "a@example.com", phone: "9876543210", address1: "12 MG Road", address2: "", city: "Pune", state: "Maharashtra" as const, pincode: "411001", note: "" };
let variantId = "";
let categoryId = "";
const key = () => Math.random().toString(36).slice(2).padEnd(20, "x");
const stock = async () => (await sql()`SELECT stock FROM product_variants WHERE id = ${variantId}`)[0].stock as number;

beforeAll(async () => {
  execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" });
});

beforeEach(async () => {
  await sql()`TRUNCATE orders, order_items, order_events, product_images, product_variants, products, categories, rate_limits CASCADE`;
  await sql()`DELETE FROM settings`;
  const [c] = await sql()`INSERT INTO categories (slug, name) VALUES ('bras', 'Bras') RETURNING id`;
  categoryId = c.id;
  const p = await saveProduct({
    name: "Test Bra", slug: "", categoryId, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [],
    price: 79900, mrp: null, status: "published", isFeatured: false, isNew: false, tags: [], seoTitle: "", seoDescription: "",
    images: [{ url: "/media/x.webp", alt: "", color: null, width: null, height: null }],
    variants: [{ sku: "TB-34B", size: "34B", color: "Black", colorHex: "#000000", stock: 3, isActive: true }],
  });
  variantId = (await sql()`SELECT id FROM product_variants WHERE product_id = ${p.id}`)[0].id;
});

afterAll(async () => { await sql().end({ timeout: 5 }); });

describe("placeOrder", () => {
  it("decrements stock and prices server-side", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    expect(o.status).toBe("placed");
    expect(o.total).toBe(79900 * 2); // above free-shipping threshold
    expect(await stock()).toBe(1);
  });

  it("never oversells under concurrency", async () => {
    const attempts = Array.from({ length: 10 }, () => placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: key() }));
    const results = await Promise.allSettled(attempts);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason instanceof CheckoutError)).toBe(true);
    expect(await stock()).toBe(0);
  });

  it("is idempotent for double submits", async () => {
    const k = key();
    const [a, b] = await Promise.all([
      placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: k }),
      placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: k }),
    ]);
    expect(a.id).toBe(b.id);
    expect(await stock()).toBe(2);
    expect((await sql()`SELECT count(*)::int AS n FROM orders`)[0].n).toBe(1);
  });

  it("rejects more than available with a clear message", async () => {
    await expect(placeOrder({ customer, items: [{ variantId, quantity: 5 }], paymentMethod: "cod", idempotencyKey: key() })).rejects.toThrow(/Only 3 left/);
    expect(await stock()).toBe(3);
  });

  it("rejects unpublished products", async () => {
    await sql()`UPDATE products SET status = 'draft'`;
    await expect(placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: key() })).rejects.toThrow(/no longer available/);
  });
});

describe("online payment lifecycle", () => {
  it("releases expired reservations exactly once", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "razorpay", idempotencyKey: key() });
    expect(o.status).toBe("pending_payment");
    expect(await stock()).toBe(1);
    await sql()`UPDATE orders SET reserved_until = now() - interval '1 minute' WHERE id = ${o.id}`;
    expect(await releaseExpiredReservations()).toBe(1);
    expect(await releaseExpiredReservations()).toBe(0);
    expect(await stock()).toBe(3);
  });

  it("marks paid idempotently", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "razorpay", idempotencyKey: key() });
    await sql()`UPDATE orders SET razorpay_order_id = 'order_T1' WHERE id = ${o.id}`;
    const a = await markOrderPaid("order_T1", "pay_1", "checkout");
    const b = await markOrderPaid("order_T1", "pay_1", "webhook");
    expect(a?.status).toBe("placed");
    expect(b?.status).toBe("placed");
    expect((await sql()`SELECT count(*)::int AS n FROM order_events WHERE order_id = ${o.id} AND note LIKE 'Payment received%'`)[0].n).toBe(1);
  });

  it("late payment re-reserves stock if still available", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "razorpay", idempotencyKey: key() });
    await sql()`UPDATE orders SET razorpay_order_id = 'order_T2', reserved_until = now() - interval '1 minute' WHERE id = ${o.id}`;
    await releaseExpiredReservations();
    expect(await stock()).toBe(3);
    const r = await markOrderPaid("order_T2", "pay_2", "webhook");
    expect(r?.status).toBe("placed");
    expect(await stock()).toBe(2);
  });

  it("late payment with no stock goes to review, never lost", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 3 }], paymentMethod: "razorpay", idempotencyKey: key() });
    await sql()`UPDATE orders SET razorpay_order_id = 'order_T3', reserved_until = now() - interval '1 minute' WHERE id = ${o.id}`;
    await releaseExpiredReservations();
    await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    const r = await markOrderPaid("order_T3", "pay_3", "webhook");
    expect(r?.status).toBe("payment_review");
    expect(await stock()).toBe(1); // untouched by the failed re-reservation
    const [row] = await sql()`SELECT payment_status FROM orders WHERE id = ${o.id}`;
    expect(row.payment_status).toBe("paid");
  });
});

describe("admin actions", () => {
  it("cancelling restores stock once", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    await updateOrderStatus(o.id, "cancelled", "test");
    await updateOrderStatus(o.id, "cancelled", "test");
    expect(await stock()).toBe(3);
  });

  it("reopening a cancelled order takes the stock out again (no double counting)", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    expect(await stock()).toBe(1);
    await updateOrderStatus(o.id, "cancelled", "test");
    expect(await stock()).toBe(3);
    await updateOrderStatus(o.id, "shipped", "test");
    expect(await stock()).toBe(1);
    await updateOrderStatus(o.id, "delivered", "test");
    expect(await stock()).toBe(1);
    await updateOrderStatus(o.id, "returned", "test");
    expect(await stock()).toBe(3);
  });

  it("refuses to reopen a cancelled order whose items sold out meanwhile", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    await updateOrderStatus(o.id, "cancelled", "test");
    await placeOrder({ customer, items: [{ variantId, quantity: 3 }], paymentMethod: "cod", idempotencyKey: key() });
    expect(await stock()).toBe(0);
    await expect(updateOrderStatus(o.id, "placed", "test")).rejects.toBeInstanceOf(ReopenStockError);
    expect(await stock()).toBe(0);
    const [row] = await sql()`SELECT status FROM orders WHERE id = ${o.id}`;
    expect(row.status).toBe("cancelled");
  });

  it("saving a product never undoes sales made while the editor was open", async () => {
    const [p] = await sql()`SELECT id FROM products`;
    const base = { id: p.id, name: "Test Bra", slug: "test-bra", categoryId, description: "edited", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [], price: 79900, mrp: null, status: "published" as const, isFeatured: false, isNew: false, tags: [], seoTitle: "", seoDescription: "", images: [{ url: "/media/x.webp", alt: "", color: null, width: null, height: null }] };
    // Owner opens the editor: stock 3. A customer buys 2 meanwhile.
    await placeOrder({ customer, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() });
    // Owner saves a description change without touching stock (screen still says 3).
    let res = await saveProduct({ ...base, variants: [{ id: variantId, sku: "TB-34B", size: "34B", color: "Black", colorHex: null, stock: 3, stockBase: 3, isActive: true }] });
    expect(await stock()).toBe(1);
    expect(res.stockAdjusted).toBe(true);
    expect(res.variants[0].stock).toBe(1);
    // Owner adds 5 units on top of what the screen showed (1 → 6) after reloading.
    res = await saveProduct({ ...base, variants: [{ id: variantId, sku: "TB-34B", size: "34B", color: "Black", colorHex: null, stock: 6, stockBase: 1, isActive: true }] });
    expect(await stock()).toBe(6);
    expect(res.stockAdjusted).toBe(false);
    // Lowering below what sold since opening never goes negative.
    await placeOrder({ customer, items: [{ variantId, quantity: 5 }], paymentMethod: "cod", idempotencyKey: key() });
    await saveProduct({ ...base, variants: [{ id: variantId, sku: "TB-34B", size: "34B", color: "Black", colorHex: null, stock: 0, stockBase: 6, isActive: true }] });
    expect(await stock()).toBe(0);
  });

  it("editing a product keeps variant ids stable and handles size renames/swaps", async () => {
    const [p] = await sql()`SELECT id FROM products`;
    const base = { id: p.id, name: "Test Bra", slug: "test-bra", categoryId, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [], price: 79900, mrp: 99900, status: "published" as const, isFeatured: true, isNew: false, tags: [], seoTitle: "", seoDescription: "", images: [{ url: "/media/x.webp", alt: "", color: null, width: null, height: null }] };
    await saveProduct({ ...base, variants: [
      { id: variantId, sku: "TB-34B", size: "34B", color: "Black", colorHex: null, stock: 7, isActive: true },
      { sku: "TB-36C", size: "36C", color: "Black", colorHex: null, stock: 4, isActive: true },
    ] });
    expect(await stock()).toBe(7);
    const vs = await sql()`SELECT id, size, sku FROM product_variants ORDER BY sku`;
    // Swap SKUs between the two variants — must not violate unique constraints.
    await saveProduct({ ...base, variants: [
      { id: vs[0].id, sku: "TB-36C", size: "34B", color: "Black", colorHex: null, stock: 1, isActive: true },
      { id: vs[1].id, sku: "TB-34B", size: "36C", color: "Black", colorHex: null, stock: 1, isActive: true },
    ] });
    const after = await sql()`SELECT id, size, sku FROM product_variants ORDER BY size`;
    expect(after.map((v) => v.id).sort()).toEqual(vs.map((v) => v.id).sort());
    expect(after.find((v) => v.size === "34B")!.sku).toBe("TB-36C");
  });
});

describe("catalog queries", () => {
  it("lists, searches, filters and sorts", async () => {
    expect((await listProducts()).total).toBe(1);
    expect((await listProducts({ q: "test bra" })).total).toBe(1);
    expect((await listProducts({ q: "nonexistent" })).total).toBe(0);
    expect((await listProducts({ q: "100%_\\" })).total).toBe(0);
    expect((await listProducts({ sizes: ["34B"], colors: ["black"] })).total).toBe(1);
    expect((await listProducts({ sizes: ["40DD"] })).total).toBe(0);
    expect((await listProducts({ minPrice: 80000 })).total).toBe(0);
    for (const sort of ["featured", "newest", "price-asc", "price-desc"] as const) expect((await listProducts({ sort })).items).toHaveLength(1);
    expect((await listProducts({ categoryId, featuredOnly: true })).total).toBe(0);
    expect(await listingFacets(categoryId)).toEqual({ sizes: ["34B"], colors: [{ name: "black", hex: "#000000" }] });
    expect((await getProduct({ slug: "test-bra" }))?.variants).toHaveLength(1);
    await sql()`UPDATE products SET status = 'draft'`;
    expect(await getProduct({ slug: "test-bra" })).toBeNull();
    expect((await listProducts()).total).toBe(0);
  });
});
