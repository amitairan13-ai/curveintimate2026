// Demo catalogue for local development and previews. Refuses to run against a store that already has products.
// Usage: npm run db:seed   (add --force to seed anyway)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import sharp from "sharp";

import { resolveDatabaseUrl } from "../src/lib/database-url.mjs";
const url = resolveDatabaseUrl(process.env)?.url;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
const sql = postgres(url, { max: 1, onnotice: () => {} });
const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? ".uploads");

const [{ n }] = await sql`SELECT count(*)::int AS n FROM products`;
if (n > 0 && !process.argv.includes("--force")) { console.log(`[seed] ${n} products exist — skipping (use --force).`); await sql.end(); process.exit(0); }

async function placeholder(label, a, b) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="900" height="1200" fill="url(#g)"/><ellipse cx="450" cy="560" rx="230" ry="300" fill="#ffffff" opacity="0.12"/>
  <text x="450" y="1080" font-family="Georgia, serif" font-size="56" fill="#ffffff" text-anchor="middle" opacity="0.9">${label}</text></svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
  const rel = `seed/${randomUUID()}.webp`;
  await mkdir(path.join(uploadDir, "seed"), { recursive: true });
  await writeFile(path.join(uploadDir, rel), buf);
  return `/media/${rel}`;
}

const braGuide = { unit: "cm", columns: ["Size", "Underbust", "Bust"], rows: [["32B", "68–72", "82–84"], ["34B", "73–77", "87–89"], ["34C", "73–77", "89–91"], ["36C", "78–82", "94–96"], ["36D", "78–82", "96–98"], ["38D", "83–87", "101–103"]], notes: "Sample chart — replace with your own garment measurements." };
const pantyGuide = { unit: "cm", columns: ["Size", "Waist", "Hips"], rows: [["S", "66–71", "89–94"], ["M", "71–76", "94–99"], ["L", "76–84", "99–107"], ["XL", "84–92", "107–115"], ["XXL", "92–100", "115–123"]], notes: "Sample chart — replace with your own garment measurements." };

const cats = [
  ["bras", "Bras", "Everyday support, from T-shirt bras to lace.", braGuide, "#8a4a55", "#5a1f2b"],
  ["panties", "Panties", "Soft, breathable briefs and hipsters.", pantyGuide, "#c79a9f", "#8a5560"],
  ["sleepwear", "Sleepwear", "Comfortable sets for slow mornings.", pantyGuide, "#a89080", "#6b5548"],
  ["sets", "Lingerie sets", "Coordinated bra and panty sets.", braGuide, "#6b2f3a", "#35171d"],
];
const catIds = {};
for (const [i, [slug, name, desc, guide, a, b]] of cats.entries()) {
  const img = await placeholder("", a, b);
  const [c] = await sql`INSERT INTO categories (slug, name, description, image_url, sort_order, size_guide) VALUES (${slug}, ${name}, ${desc}, ${img}, ${i}, ${sql.json(guide)})
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`;
  catIds[slug] = c.id;
}

const colors = { Black: "#1c1c1c", Nude: "#d9b8a0", Maroon: "#5a1f2b", Blush: "#e8b4b8", Navy: "#1f2a44" };
const products = [
  ["Everyday Cotton T-shirt Bra", "bras", 79900, 99900, ["32B", "34B", "34C", "36C", "36D", "38D"], ["Black", "Nude"], true, "92% cotton, 8% elastane", [["Padding", "Lightly padded"], ["Wiring", "Non-wired"], ["Coverage", "Full"], ["Closure", "Back hook, 3 positions"]]],
  ["Lace Plunge Bra", "bras", 119900, null, ["32B", "34B", "34C", "36C"], ["Maroon", "Black"], true, "Nylon lace, cotton lining", [["Padding", "Padded"], ["Wiring", "Underwired"], ["Coverage", "Demi"]]],
  ["Seamless Minimiser", "bras", 149900, 179900, ["34C", "36C", "36D", "38D"], ["Nude"], false, "Microfibre", [["Padding", "Non-padded"], ["Wiring", "Underwired"], ["Coverage", "Full"]]],
  ["Cotton Hipster (Pack of 3)", "panties", 69900, null, ["S", "M", "L", "XL", "XXL"], ["Blush", "Navy"], true, "95% cotton, 5% elastane", [["Rise", "Mid"], ["Pack of", "3"]]],
  ["High-waist Brief", "panties", 49900, 59900, ["M", "L", "XL", "XXL"], ["Black", "Nude"], false, "Modal blend", [["Rise", "High"]]],
  ["Satin Pyjama Set", "sleepwear", 219900, null, ["S", "M", "L", "XL"], ["Maroon", "Navy"], true, "Polyester satin", [["Includes", "Shirt + pyjama"]]],
  ["Lace Bralette Set", "sets", 169900, 199900, ["S", "M", "L", "XL"], ["Black", "Blush"], false, "Stretch lace", [["Padding", "Removable pads"], ["Wiring", "Non-wired"]]],
];
for (const [name, cat, price, mrp, sizes, cols, featured, fabric, specs] of products) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const [p] = await sql`INSERT INTO products (slug, name, category_id, description, fabric, care, fit_notes, specs, price, mrp, status, is_featured, is_new, tags, published_at)
    VALUES (${slug}, ${name}, ${catIds[cat]}, ${`${name} — soft, breathable and made to be worn all day. Demo product: replace with your own description.`}, ${fabric},
      'Hand wash cold. Do not bleach. Dry flat in shade.', 'True to size. Between sizes? Go up.', ${sql.json(specs.map(([label, value]) => ({ label, value })))}, ${price}, ${mrp}, 'published', ${featured}, ${!featured}, ${[cat]}, now())
    ON CONFLICT (slug) DO NOTHING RETURNING id`;
  if (!p) continue;
  let order = 0;
  for (const c of cols) {
    for (const view of ["Front", "Back"]) {
      const url = await placeholder(`${c} · ${view}`, colors[c], "#35171d");
      await sql`INSERT INTO product_images (product_id, url, alt, color, width, height, sort_order) VALUES (${p.id}, ${url}, ${`${name} in ${c}, ${view.toLowerCase()} view`}, ${c}, 900, 1200, ${order++})`;
    }
  }
  let i = 0;
  for (const c of cols) for (const s of sizes) {
    const stock = (i * 7) % 11; // some sizes sold out, some low
    await sql`INSERT INTO product_variants (product_id, sku, size, color, color_hex, stock, sort_order) VALUES (${p.id}, ${`${slug.slice(0, 6).toUpperCase()}-${c.slice(0, 3).toUpperCase()}-${s}`}, ${s}, ${c}, ${colors[c]}, ${stock}, ${i++})`;
  }
}
console.log("[seed] demo catalogue created");
await sql.end();
