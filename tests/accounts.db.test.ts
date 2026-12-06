import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://ci:ci@localhost:5432/curveintimate_test";
process.env.DATABASE_URL = TEST_DB;

const { sql } = await import("@/lib/db");
const auth = await import("@/lib/customer-auth");
const { placeOrder } = await import("@/lib/orders");
const { saveProduct } = await import("@/lib/admin-products");
const { signUpSchema, profileSchema } = await import("@/lib/validation");
const { cookieJar } = await import("next/headers") as unknown as { cookieJar: Map<string, string> };

const details = { name: "Asha Rao", email: "asha@example.com", phone: "9876543210", address1: "12 MG Road", address2: "", city: "Pune", state: "Maharashtra" as const, pincode: "411001", note: "" };
const key = () => Math.random().toString(36).slice(2).padEnd(20, "x");
let variantId = "";

beforeAll(() => {
  execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" });
});

beforeEach(async () => {
  cookieJar.clear();
  await sql()`TRUNCATE customers, orders, order_items, order_events, product_images, product_variants, products, categories, rate_limits CASCADE`;
  const [c] = await sql()`INSERT INTO categories (slug, name) VALUES ('bras', 'Bras') RETURNING id`;
  const p = await saveProduct({
    name: "Test Bra", slug: "", categoryId: c.id, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [],
    price: 79900, mrp: null, status: "published", isFeatured: false, isNew: false, tags: [], seoTitle: "", seoDescription: "",
    images: [{ url: "/media/x.webp", alt: "", color: null, width: null, height: null }],
    variants: [{ sku: "TB-34B", size: "34B", color: "Black", colorHex: "#000000", stock: 5, isActive: true }],
  });
  variantId = (await sql()`SELECT id FROM product_variants WHERE product_id = ${p.id}`)[0].id;
});

afterAll(async () => { await sql().end({ timeout: 5 }); });

const newAccount = (email = "asha@example.com") =>
  auth.signUp(signUpSchema.parse({ name: "Asha Rao", email, phone: "", password: "correct-horse" }));

describe("customer accounts", () => {
  it("signs up, keeps a session, and signs in with the right password only", async () => {
    const s = await newAccount("Asha@Example.com ");
    await auth.createCustomerSession(s);
    const me = await auth.getCustomer();
    expect(me?.email).toBe("asha@example.com");
    expect(await auth.signIn("ASHA@example.com", "correct-horse")).not.toBeNull();
    expect(await auth.signIn("asha@example.com", "wrong-password")).toBeNull();
    expect(await auth.signIn("nobody@example.com", "correct-horse")).toBeNull();
  });

  it("refuses a second account with the same email, even when two sign-ups race", async () => {
    const results = await Promise.allSettled([newAccount(), newAccount(), newAccount()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason instanceof auth.AccountError)).toBe(true);
  });

  it("shows only orders placed while signed in to that account", async () => {
    const asha = await newAccount();
    const other = await newAccount("other@example.com");
    // A guest order with the same email must NOT appear in the account.
    await placeOrder({ customer: details, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: key() });
    const mine = await placeOrder({ customer: details, items: [{ variantId, quantity: 2 }], paymentMethod: "cod", idempotencyKey: key() }, { customerId: asha.id });
    await placeOrder({ customer: details, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: key() }, { customerId: other.id });
    const list = await auth.listCustomerOrders(asha.id);
    expect(list.map((o) => o.id)).toEqual([mine.id]);
    expect(list[0].item_count).toBe(2);
  });

  it("remembers checkout details only when none are saved", async () => {
    const s = await newAccount();
    await auth.createCustomerSession(s);
    await auth.rememberCheckoutDetails((await auth.getCustomer())!, details);
    let me = await auth.getCustomer();
    expect(me?.phone).toBe("9876543210");
    expect(me?.address.pincode).toBe("411001");
    await auth.rememberCheckoutDetails(me!, { ...details, pincode: "560001", phone: "9123456789" });
    me = await auth.getCustomer();
    expect(me?.address.pincode).toBe("411001");
    expect(me?.phone).toBe("9876543210");
  });

  it("changing the password signs out old sessions", async () => {
    const s = await newAccount();
    await auth.createCustomerSession(s);
    const oldToken = cookieJar.get(auth.CUSTOMER_COOKIE)!;
    expect(await auth.changeCustomerPassword(s.id, "wrong", "new-password-1")).toBe(false);
    expect(await auth.changeCustomerPassword(s.id, "correct-horse", "new-password-1")).toBe(true);
    expect(await auth.getCustomer()).not.toBeNull(); // this device got a fresh session
    cookieJar.set(auth.CUSTOMER_COOKIE, oldToken);
    expect(await auth.getCustomer()).toBeNull(); // the old one no longer works
    expect(await auth.signIn("asha@example.com", "new-password-1")).not.toBeNull();
  });

  it("rejects tampered or admin tokens", async () => {
    const s = await newAccount();
    await auth.createCustomerSession(s);
    const t = cookieJar.get(auth.CUSTOMER_COOKIE)!;
    cookieJar.set(auth.CUSTOMER_COOKIE, t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA"));
    expect(await auth.getCustomer()).toBeNull();
    cookieJar.set(auth.CUSTOMER_COOKIE, "garbage");
    expect(await auth.getCustomer()).toBeNull();
  });

  it("only allows safe redirects after sign in", () => {
    expect(auth.safeNext("/checkout")).toBe("/checkout");
    expect(auth.safeNext("/p/silk-bra?x=1")).toBe("/p/silk-bra?x=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/admin", "/api/x", "javascript:alert(1)", "", undefined, 42]) {
      expect(auth.safeNext(bad)).toBe("/account");
    }
  });

  it("validates sign-up and profile input", () => {
    expect(signUpSchema.safeParse({ name: "A", email: "x", phone: "123", password: "short" }).success).toBe(false);
    expect(signUpSchema.parse({ name: "Asha", email: " A@B.com ", phone: "+91 98765 43210", password: "longenough" })).toMatchObject({ email: "a@b.com", phone: "9876543210" });
    expect(profileSchema.safeParse({ name: "Asha", phone: "", address1: "", address2: "", city: "", state: "", pincode: "" }).success).toBe(true);
    expect(profileSchema.safeParse({ name: "Asha", phone: "", address1: "", address2: "", city: "", state: "Narnia", pincode: "" }).success).toBe(false);
  });
});
