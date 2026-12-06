// End-to-end journey against a running server: owner publishes a product, shopper buys it.
// Usage: BASE_URL=http://localhost:3000 ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/e2e/journey.mjs [screenshotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// Uses the project dependency if installed, otherwise a globally installed Playwright.
const { chromium, devices } = (() => { try { return require("playwright"); } catch { return require(require.resolve("playwright", { paths: [process.env.NODE_PATH ?? "", "/usr/lib/node_modules", "/usr/local/lib/node_modules"].filter(Boolean) })); } })();
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const snap = async (page, name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: false });
const errors = [];
const step = (m) => console.log("✓", m);

const photo = path.join(process.env.TMPDIR ?? "/tmp", `ci-e2e-${Date.now()}.jpg`);
writeFileSync(photo, await sharp({ create: { width: 1500, height: 2000, channels: 3, background: { r: 120, g: 40, b: 60 } } }).jpeg().toBuffer());

const browser = await chromium.launch();
try {
  // ---------- Owner ----------
  const admin = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  admin.on("pageerror", (e) => errors.push(`admin: ${e.message}`));
  await admin.goto(`${BASE}/admin`);
  await admin.waitForURL(/\/admin\/login/);
  await admin.fill("#email", process.env.ADMIN_EMAIL);
  await admin.fill("#password", "wrong-password");
  await admin.click("button:has-text('Log in')");
  await admin.waitForSelector("text=Incorrect email or password");
  step("wrong password rejected");
  await admin.fill("#email", process.env.ADMIN_EMAIL);
  await admin.fill("#password", process.env.ADMIN_PASSWORD);
  await admin.click("button:has-text('Log in')");
  await admin.waitForURL(`${BASE}/admin`);
  await snap(admin, "01-admin-dashboard");
  step("owner logged in");

  const name = `E2E Lace Bra ${Date.now().toString(36)}`;
  await admin.goto(`${BASE}/admin/products/new`);
  await admin.fill("#name", name);
  await admin.fill("#desc", "Soft lace bra made in the e2e test.");
  await admin.fill("#fabric", "Nylon lace");
  await admin.setInputFiles("input[type=file]", photo);
  await admin.waitForSelector("text=Main", { timeout: 30000 });
  step("photo uploaded");
  await admin.click("button:has-text('S – XXL')");
  await admin.fill("input[placeholder='Colour name']", "Wine");
  await admin.click("button:has-text('Add colour')");
  await admin.waitForSelector("text=5 variants");
  await admin.locator("input[aria-label='Stock for M Wine']").fill("2");
  await admin.locator("input[aria-label='Stock for L Wine']").fill("5");
  await admin.fill("#price", "899");
  await admin.fill("#mrp", "1199");
  await admin.selectOption("#cat", { label: "Bras" });
  await snap(admin, "02-admin-product-editor");
  await admin.click("button:has-text('Save & publish')");
  await admin.waitForURL(/\/admin\/products\/[0-9a-f-]{36}/, { timeout: 30000 });
  await admin.waitForSelector("text=All changes saved");
  const productUrl = await admin.locator("a:has-text('View on store')").getAttribute("href");
  step(`product published at ${productUrl}`);

  // ---------- Shopper (mobile) ----------
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const shop = await ctx.newPage();
  shop.on("pageerror", (e) => errors.push(`shop: ${e.message}`));
  await shop.goto(`${BASE}/`);
  await snap(shop, "03-mobile-home");
  await shop.goto(`${BASE}/shop?q=${encodeURIComponent("e2e lace")}`);
  await shop.waitForSelector(`text=${name}`);
  step("product appears in storefront search");
  await shop.goto(`${BASE}${productUrl}`);
  await shop.waitForSelector("h1");
  await snap(shop, "04-mobile-product");
  await shop.locator("button[aria-label='S, sold out']").waitFor();
  step("sold-out size shown as disabled");
  await shop.click("button:has-text('Add to bag')");
  await shop.waitForSelector("text=Please choose a size.");
  step("add without size is blocked with a message");
  await shop.click("button[aria-label='M']");
  await shop.click("button:has-text('Add to bag')");
  await shop.waitForSelector("text=Added ✓");
  await shop.goto(`${BASE}/bag`);
  await shop.waitForSelector("text=₹899");
  // Rapid double-tap past available stock: the bag must self-correct to 2.
  await shop.click("button[aria-label='Increase quantity']");
  await shop.click("button[aria-label='Increase quantity']", { force: true, timeout: 2000 }).catch(() => {});
  await shop.waitForFunction(() => document.querySelector("[aria-live=polite]")?.textContent === "2", null, { timeout: 10000 });
  await shop.locator("button[aria-label='Increase quantity']").isDisabled().then((d) => { if (!d) throw new Error("+ not disabled at stock limit"); });
  await shop.waitForSelector("text=₹1,798");
  step("bag caps quantity at available stock (2), even on rapid taps");
  await snap(shop, "05-mobile-bag");
  await shop.click("a:has-text('Checkout')");
  await shop.waitForURL(/\/checkout/);
  await shop.click("button:has-text('Place order')");
  await shop.waitForSelector("text=Please check the highlighted fields.");
  step("empty checkout shows field errors");
  await shop.fill("#f-name", "Asha Rao");
  await shop.fill("#f-email", "asha@example.com");
  await shop.fill("#f-phone", "98765 43210");
  await shop.fill("#f-address1", "12, MG Road, Koregaon Park");
  await shop.fill("#f-pincode", "411001");
  await shop.fill("#f-city", "Pune");
  await shop.selectOption("#f-state", "Maharashtra");
  await snap(shop, "06-mobile-checkout");
  await shop.click("button:has-text('Place order')");
  await shop.waitForURL(/\/order\/[0-9a-f-]{36}/, { timeout: 30000 });
  await shop.waitForSelector("text=Thank you, Asha!");
  const orderNumber = (await shop.locator("p.eyebrow").first().innerText()).match(/CI-\d+/i)[0].toUpperCase();
  await snap(shop, "07-mobile-confirmation");
  step(`order placed: ${orderNumber}`);
  const bagCount = await shop.locator("a[aria-label^='Bag']").getAttribute("aria-label");
  if (bagCount !== "Bag, 0 items") throw new Error(`bag not cleared: ${bagCount}`);
  step("bag cleared after order");

  // Product now sold out in M
  await shop.goto(`${BASE}${productUrl}`);
  await shop.locator("button[aria-label='M, sold out']").waitFor();
  step("stock decremented on storefront");

  // Order tracking
  await shop.goto(`${BASE}/track`);
  await shop.fill("#order", orderNumber);
  await shop.fill("#phone", "9876543210");
  await shop.click("button:has-text('Find my order')");
  await shop.waitForURL(/\/order\//);
  step("order found via tracking");

  // ---------- Owner fulfils ----------
  await admin.goto(`${BASE}/admin/orders`);
  await admin.click(`a:has-text('${orderNumber}')`);
  await admin.waitForSelector("text=Asha Rao");
  await snap(admin, "08-admin-order");
  admin.on("dialog", (d) => d.accept());
  await admin.selectOption("#st", "cancelled");
  await admin.click("button:has-text('Save changes')");
  await admin.waitForSelector("text=Order updated.");
  step("owner cancelled order");
  await shop.goto(`${BASE}${productUrl}`);
  await shop.locator("button[aria-label='M']").waitFor();
  step("cancellation returned stock to the store");

  // Settings change shows live
  await admin.goto(`${BASE}/admin/settings`);
  await admin.fill("#announcement", "E2E announcement — live now");
  await admin.click("button:has-text('Save settings')");
  await admin.waitForSelector("text=Settings saved");
  await shop.goto(`${BASE}/`);
  await shop.waitForSelector("text=E2E announcement — live now");
  step("settings change visible on storefront immediately");

  // Unpublish hides it
  await admin.goto(`${BASE}/admin/products?q=${encodeURIComponent(name)}`);
  await admin.click("button:has-text('Unpublish')");
  await admin.waitForSelector("text=Product moved to drafts.");
  const res = await shop.goto(`${BASE}${productUrl}`);
  if (res.status() !== 404) throw new Error(`unpublished product returned ${res.status()}`);
  step("unpublished product is hidden (404)");

  if (errors.length) throw new Error("Browser errors:\n" + errors.join("\n"));
  console.log("\nALL JOURNEY CHECKS PASSED");
} catch (e) {
  console.error("✗ FAILED:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
