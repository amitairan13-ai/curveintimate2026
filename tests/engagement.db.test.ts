import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { execSync } from "node:child_process";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://ci:ci@localhost:5432/curveintimate_test";
process.env.DATABASE_URL = TEST_DB;
process.env.ADMIN_EMAIL = "owner@example.com";

const { sql } = await import("@/lib/db");
const { placeOrder, updateOrderStatus } = await import("@/lib/orders");
const { saveProduct } = await import("@/lib/admin-products");
const subs = await import("@/lib/subscribers");
const favs = await import("@/lib/favourites");
const fb = await import("@/lib/feedback");
const { processOutbox, enqueueEmail } = await import("@/lib/email");
const team = await import("@/lib/team");
const { saveSettings, getSettings } = await import("@/lib/settings");

const customer = { name: "Asha Rao", email: "asha@example.com", phone: "9876543210", address1: "12 MG Road", address2: "", city: "Pune", state: "Maharashtra" as const, pincode: "411001", note: "" };
let productId = "";
let variantId = "";

beforeAll(() => { execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" }); });
beforeEach(async () => {
  delete process.env.RESEND_API_KEY;
  await sql()`TRUNCATE orders, order_items, order_events, product_images, product_variants, products, categories, rate_limits,
    subscribers, favourites, order_feedback, admin_notifications, email_outbox CASCADE`;
  await sql()`DELETE FROM settings`;
  await sql()`DELETE FROM admin_users`;
  const p = await saveProduct({
    name: "Lace Bra", slug: "", categoryId: null, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [],
    price: 79900, mrp: null, status: "published", isFeatured: false, isNew: false, tags: [], seoTitle: "", seoDescription: "",
    images: [], variants: [{ sku: "LB-L", size: "L", color: "", colorHex: null, stock: 5, isActive: true }],
  });
  productId = p.id;
  variantId = (await sql()`SELECT id FROM product_variants WHERE product_id = ${p.id}`)[0].id;
});
afterAll(async () => { vi.unstubAllGlobals(); await sql().end({ timeout: 5 }); });

describe("subscribers", () => {
  it("cleans Indian phones and emails", () => {
    expect(subs.cleanPhone("+91 98765-43210")).toBe("9876543210");
    expect(subs.cleanPhone("09876543210")).toBe("9876543210");
    expect(subs.cleanPhone("12345")).toBeNull();
    expect(subs.cleanEmail("  A@B.Co ")).toBe("a@b.co");
    expect(subs.cleanEmail("nope")).toBeNull();
  });

  it("merges the same person found by email or phone, and opt-in only adds", async () => {
    const a = await subs.subscribe({ email: "x@example.com", emailOptIn: true, phoneOptIn: false, source: "footer" });
    const b = await subs.subscribe({ email: "x@example.com", phone: "9123456789", emailOptIn: false, phoneOptIn: true, source: "checkout" });
    expect(b?.id).toBe(a?.id);
    const [r] = await sql()`SELECT email, phone, email_opt_in, phone_opt_in FROM subscribers`;
    expect(r).toMatchObject({ email: "x@example.com", phone: "9123456789", email_opt_in: true, phone_opt_in: true });
    expect(await subs.subscribe({ email: "bad", phone: "1", emailOptIn: true, phoneOptIn: true, source: "footer" })).toBeNull();
  });

  it("survives parallel sign-ups of the same email", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => subs.subscribe({ email: "race@example.com", emailOptIn: true, phoneOptIn: false, source: "footer" })));
    expect(new Set(results.map((r) => r?.id)).size).toBe(1);
    expect((await sql()`SELECT count(*)::int AS n FROM subscribers`)[0].n).toBe(1);
  });

  it("unsubscribes with the token from every channel", async () => {
    await subs.subscribe({ email: "u@example.com", phone: "9000000001", emailOptIn: true, phoneOptIn: true, source: "footer" });
    const [{ unsub_token }] = await sql()`SELECT unsub_token FROM subscribers`;
    expect(await subs.unsubscribe("not-a-token")).toBeNull();
    expect(await subs.unsubscribe(unsub_token)).toMatchObject({ email: "u@example.com" });
    expect(await subs.subscriberCounts()).toEqual({ email: 0, phone: 0, total: 0 });
    expect((await subs.listSubscribers({ filter: "unsubscribed" })).length).toBe(1);
  });
});

describe("favourites", () => {
  it("records once per visitor, alerts the team, and asks anonymous visitors for contact", async () => {
    const r1 = await favs.addFavourite(productId, "visitor-aaaa1111", null);
    const r2 = await favs.addFavourite(productId, "visitor-aaaa1111", null);
    expect(r1).toEqual({ ok: true, needContact: true });
    expect(r2.ok).toBe(true);
    expect((await sql()`SELECT count(*)::int AS n FROM favourites`)[0].n).toBe(1);
    expect((await sql()`SELECT count(*)::int AS n FROM admin_notifications WHERE kind = 'favourite'`)[0].n).toBe(1);
  });

  it("turns a visitor into a lead with an emailed alert", async () => {
    await favs.addFavourite(productId, "visitor-bbbb2222", null);
    expect(await favs.attachContact("visitor-bbbb2222", { name: "Meera", email: "", phone: "9811111111" })).toBe(1);
    const leads = await favs.listFavouriteLeads({ identifiedOnly: true });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ name: "Meera", phone: "9811111111", handled: false });
    expect((await sql()`SELECT to_addr FROM email_outbox`)[0].to_addr).toBe("owner@example.com");
    await favs.markLeadHandled("visitor-bbbb2222");
    expect((await favs.listFavouriteLeads({ identifiedOnly: true }))[0].handled).toBe(true);
  });

  it("ignores unpublished products and respects the alert switch", async () => {
    await sql()`UPDATE products SET status = 'draft'`;
    expect((await favs.addFavourite(productId, "visitor-cccc3333", null)).ok).toBe(false);
    await sql()`UPDATE products SET status = 'published'`;
    await saveSettings({ ...(await getSettings()), notifyFavourites: false });
    await favs.addFavourite(productId, "visitor-cccc3333", null);
    expect((await sql()`SELECT count(*)::int AS n FROM admin_notifications`)[0].n).toBe(0);
  });
});

describe("delivery feedback", () => {
  it("is requested on delivery, answered once, and low ratings alert the team", async () => {
    const o = await placeOrder({ customer, items: [{ variantId, quantity: 1 }], paymentMethod: "cod", idempotencyKey: "fb-key-0000000000001" });
    await updateOrderStatus(o.id, "shipped", "test");
    await updateOrderStatus(o.id, "delivered", "test");
    const row = await fb.feedbackForOrder(o.id);
    expect(row?.token).toMatch(/^[0-9a-f]{36}$/);
    const mails = await sql()`SELECT dedupe_key, send_after FROM email_outbox ORDER BY created_at`;
    expect(mails.map((m) => m.dedupe_key)).toEqual(expect.arrayContaining([`order-shipped:${o.id}`, `feedback:${o.id}`]));
    const feedbackMail = mails.find((m) => m.dedupe_key === `feedback:${o.id}`)!;
    expect(new Date(feedbackMail.send_after).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000); // default: 1 day later

    // Marking delivered again doesn't duplicate anything.
    await updateOrderStatus(o.id, "delivered", "test");
    expect((await sql()`SELECT count(*)::int AS n FROM email_outbox WHERE dedupe_key = ${`feedback:${o.id}`}`)[0].n).toBe(1);

    expect((await fb.getFeedbackByToken(row!.token))?.items).toEqual(["Lace Bra (L)"]);
    expect(await fb.submitFeedback(row!.token, { rating: 9, fit: null, comment: "" })).toBe(false);
    expect(await fb.submitFeedback(row!.token, { rating: 2, fit: "small", comment: "Runs small" })).toBe(true);
    expect(await fb.submitFeedback(row!.token, { rating: 5, fit: "right", comment: "" })).toBe(false); // only once
    expect(await fb.feedbackStats()).toMatchObject({ answered: 1, average: 2, fit_small: 1 });
    const [alert] = await sql()`SELECT title FROM admin_notifications WHERE kind = 'feedback'`;
    expect(alert.title).toContain("Asha Rao");
    expect((await sql()`SELECT count(*)::int AS n FROM email_outbox WHERE subject LIKE '%★%' OR html LIKE '%Runs small%'`)[0].n).toBe(1);
  });
});

describe("email outbox", () => {
  it("waits without a key, sends once with one, and retries failures", async () => {
    expect(await enqueueEmail("k1", { to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" })).toBe(true);
    expect(await enqueueEmail("k1", { to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" })).toBe(false);
    expect((await processOutbox()).waiting).toBe(true);

    process.env.RESEND_API_KEY = "re_test";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("down", { status: 500 })).mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await processOutbox()).toMatchObject({ sent: 0, failed: 1 });
    expect(await processOutbox()).toMatchObject({ sent: 0, failed: 0 }); // backed off, not yet due
    await sql()`UPDATE email_outbox SET send_after = now() - interval '1 minute'`;
    expect(await processOutbox()).toMatchObject({ sent: 1 });
    expect(await processOutbox()).toMatchObject({ sent: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("never sends the same email twice when runs overlap", async () => {
    process.env.RESEND_API_KEY = "re_test";
    for (let i = 0; i < 5; i++) await enqueueEmail(`p${i}`, { to: "a@example.com", subject: "x", html: "x" });
    const fetchMock = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await Promise.all([processOutbox(), processOutbox(), processOutbox()]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    vi.unstubAllGlobals();
  });
});

describe("team", () => {
  it("adds and removes staff but never the owner or yourself", async () => {
    const [owner] = await sql()`INSERT INTO admin_users (email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`;
    const staff = await team.addStaff({ email: "Helper@Example.com", name: "", password: "a-long-password" });
    expect(staff).toMatchObject({ email: "helper@example.com", role: "staff", name: "helper" });
    await expect(team.addStaff({ email: "helper@example.com", name: "", password: "a-long-password" })).rejects.toThrow(/already/);
    await expect(team.addStaff({ email: "x@example.com", name: "", password: "short" })).rejects.toThrow(/10 characters/);
    await expect(team.removeStaff(owner.id, staff.id)).rejects.toThrow(/Only staff/);
    await expect(team.removeStaff(staff.id, staff.id)).rejects.toThrow(/yourself/);
    expect(await team.removeStaff(staff.id, owner.id)).toBe("helper@example.com");
    expect((await team.listTeam()).map((m) => m.role)).toEqual(["owner"]);
  });
});
