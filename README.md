# Curve Intimate — online lingerie store

A complete e-commerce website with a **no-code owner admin**. The owner uploads photos, writes product details, sets sizes, colours, stock and price, and clicks **Save & publish**. The product is live on the website immediately, with no coding.

Built from the *Lingerie Website Research & UI Blueprint*: warm ivory, charcoal and burgundy design system, fit-first product pages, size charts for each product family, guest checkout and India-ready payments.

---

## For the owner: running your store

Log in at **`yourwebsite.com/admin`**.

| I want to… | Go to |
|---|---|
| Add a new product | **Products → + Add product**. Drop in photos, type the name, price and description, add sizes (quick buttons for S–XXL and bra sizes) and colours, enter stock for each, choose a category, then **Save & publish**. |
| Hide a product without deleting it | Products → **Unpublish** (or set Visibility to *Draft*). |
| Change stock | Open the product, edit the stock grid and save. **Set all stock…** fills every size at once. |
| Copy a similar product | Products → **Duplicate**. The copy starts as a draft with 0 stock. |
| Add or edit a size chart | **Categories → Edit → Size chart**. Start from the bra or panty template and type your own measurements. It appears on every product in that category. |
| See and ship orders | **Orders**. Open an order to call or WhatsApp the customer, print a packing slip, add a courier tracking link and change the status. |
| Cancel an order | Open it, set status to **Cancelled** and save. Items go back into stock automatically. |
| Change homepage text, banner, photo | **Settings → Homepage hero / Announcement bar** |
| Change shipping fee, free-shipping amount, COD | **Settings → Shipping & payment** |
| Edit Returns, Privacy, Terms, Contact pages | **Pages** |
| Download orders for accounting | Orders → **Export CSV** |
| Change your password | **Account** |

The store protects you automatically:

- Two customers can never buy the last item at the same time; stock can't go negative.
- Double-clicking "Place order" or a flaky connection never creates duplicate orders.
- Prices are always re-checked on the server, so nobody can edit a price in their browser.
- If an online payment isn't completed within 30 minutes, the items return to stock.
- If a payment arrives late and the item has sold out, the order is flagged **Payment needs review** so you can refund it. Money is never silently lost.
- You can't publish a product without a photo, a size and a category.

> Before launch, have a professional review the starter text in **Pages** (Returns, Privacy, Terms).

---

## For developers

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL (`postgres` driver, plain SQL) · Zod · sharp · Razorpay

```
db/migrations/        SQL schema, applied in order exactly once (npm run db:migrate)
scripts/              migrate.mjs, seed.mjs (demo catalogue)
src/app/(store)/      storefront: home, shop, category, product, bag, checkout, order, track, pages
src/app/admin/        owner admin (login + panel)
src/app/api/          cart quote, checkout, payments, webhook, upload, health, cron
src/lib/              business logic: orders.ts (stock/payment), catalog.ts, auth.ts, settings.ts, storage.ts
tests/                unit + real-database tests (vitest), e2e/journey.mjs (Playwright)
```

### Run locally

Requires Node 20.9+ and PostgreSQL 14+.

```bash
cp .env.example .env.local
```

Edit `.env.local`, setting at least `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Then:

```bash
npm install
```

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

(The seed adds an optional demo catalogue.)

```bash
npm run dev
```

Open http://localhost:3000 and http://localhost:3000/admin.

### Quality checks

```bash
npm run check
```

This runs the type-check, lint, and 32 unit and database tests: concurrent overselling, idempotent checkout, reservation expiry, late payments, variant edits and catalog queries. Database tests use `TEST_DATABASE_URL` (default `postgres://ci:ci@localhost:5432/curveintimate_test`).

To run the browser journey against a running server (owner publishes a product → shopper buys on mobile → owner cancels):

```bash
BASE_URL=http://localhost:3000 ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/e2e/journey.mjs
```

GitHub Actions runs `typecheck`, `lint`, `test` and `build` on every push.

### Deploy (recommended: Vercel + Supabase, both have free tiers)

1. **Supabase**: create a project. In **Storage**, create a **public** bucket named `product-images`. Copy the *Transaction pooler* connection string and, from Project Settings → API, the project URL and `service_role` key.
2. **Vercel**: import this GitHub repo and add the environment variables from `.env.example`. Generate `SESSION_SECRET` with `openssl rand -base64 48`.
3. Deploy. The build runs database migrations automatically before compiling.
4. Visit `/admin` and log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. The owner account is created on that first login. Then change the password in **Account**.
5. **Payments** (optional): add the Razorpay keys and create a webhook pointing to `https://<site>/api/webhooks/razorpay` (events `payment.captured`, `order.paid`). Without the keys the store offers Cash on Delivery only.
6. Point your domain at Vercel and set `NEXT_PUBLIC_SITE_URL` to it.

Health check: `GET /api/health` returns `{"ok":true,"db":"up"}`. Use it with any uptime monitor.

### Security notes

- Admin sessions use signed, httpOnly cookies. Changing the password signs out all other devices. Logins are rate limited.
- Every admin page, server action and API route re-verifies the session on the server.
- Every database table has row-level security enabled, so Supabase's public API exposes nothing.
- Uploads are re-encoded with sharp (EXIF stripped, size capped), and only images are accepted.
- CSV export guards against spreadsheet formula injection, and owner-written pages never render raw HTML.
- All admin changes are recorded in an audit log (Account → Recent activity).
