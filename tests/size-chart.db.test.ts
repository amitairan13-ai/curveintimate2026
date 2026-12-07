import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://ci:ci@localhost:5432/curveintimate_test";
process.env.DATABASE_URL = TEST_DB;

const { sql } = await import("@/lib/db");
const { saveProduct } = await import("@/lib/admin-products");
const { getProduct } = await import("@/lib/catalog");
const { getStoreSizeGuide, saveStoreSizeGuide } = await import("@/lib/settings");
const { INDIA_SIZE_CHART, parseVideo, sizeGuideSchema, parseSizeGuide } = await import("@/lib/size-guide");
const { productInputSchema } = await import("@/lib/product-input");

const base = {
  name: "Chart Bra", slug: "", categoryId: null, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [],
  price: 79900, mrp: null, status: "draft" as const, isFeatured: false, isNew: false, tags: [], seoTitle: "", seoDescription: "",
  images: [], variants: [{ sku: "CB-L", size: "L", color: "", colorHex: null, stock: 2, isActive: true }],
};

beforeAll(() => { execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" }); });
beforeEach(async () => {
  await sql()`TRUNCATE orders, order_items, order_events, product_images, product_variants, products, categories CASCADE`;
  await sql()`DELETE FROM settings`;
});
afterAll(async () => { await sql().end({ timeout: 5 }); });

describe("video links", () => {
  it("accepts YouTube in all its forms and our own files", () => {
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3", "https://youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share"]) {
      expect(parseVideo(u)).toEqual({ kind: "youtube", id: "dQw4w9WgXcQ" });
    }
    expect(parseVideo("https://abc.supabase.co/storage/v1/object/public/product-images/videos/2026/12/x.mp4")?.kind).toBe("file");
    expect(parseVideo("/media/videos/2026/12/x.mov")?.kind).toBe("file");
  });
  it("rejects anything else", () => {
    for (const u of ["", "hello", "javascript:alert(1)", "https://evil.com/page", "https://youtube.com/watch?v=<script>", "http://x.com/a.mp4"]) expect(parseVideo(u)).toBeNull();
  });
});

describe("size chart validation", () => {
  it("drops empty rows and returns null for an empty chart", () => {
    const g = sizeGuideSchema.parse({ unit: "inches", columns: ["Size", "Bust"], rows: [["L", "36"], ["", ""]], notes: "", image: "", video: "" });
    expect(g?.rows).toEqual([["L", "36"]]);
    expect(g?.image).toBeNull();
    expect(sizeGuideSchema.parse({ columns: ["Size"], rows: [["", ""]] })).toBeNull();
  });
  it("allows a picture-only or video-only chart", () => {
    expect(sizeGuideSchema.parse({ image: "https://x.supabase.co/a.webp" })?.columns).toEqual([]);
    expect(sizeGuideSchema.parse({ video: "https://youtu.be/dQw4w9WgXcQ" })?.video).toBe("https://youtu.be/dQw4w9WgXcQ");
  });
  it("rejects a bad video link or image", () => {
    expect(sizeGuideSchema.safeParse({ video: "https://evil.com" }).success).toBe(false);
    expect(sizeGuideSchema.safeParse({ image: "javascript:alert(1)" }).success).toBe(false);
  });
  it("ignores junk stored in the database", () => {
    expect(parseSizeGuide({ columns: "x", rows: 5, image: "javascript:1", video: "nope" })).toBeNull();
    expect(parseSizeGuide(null)).toBeNull();
  });
});

describe("store size chart", () => {
  it("defaults to the India chart until the owner saves one", async () => {
    expect(await getStoreSizeGuide()).toEqual(INDIA_SIZE_CHART);
  });
  it("saves the owner's chart and keeps a deliberate removal", async () => {
    await saveStoreSizeGuide({ ...INDIA_SIZE_CHART, notes: "Mine", image: "https://x.supabase.co/c.webp" });
    expect((await getStoreSizeGuide())?.notes).toBe("Mine");
    await saveStoreSizeGuide(null);
    expect(await getStoreSizeGuide()).toBeNull();
  });
});

describe("per-product chart and video", () => {
  it("saves, reads back and clears", async () => {
    const input = productInputSchema.parse({ ...base, sizeGuide: { ...INDIA_SIZE_CHART, rows: INDIA_SIZE_CHART.rows.slice(0, 2) }, videoUrl: "https://youtu.be/dQw4w9WgXcQ" });
    const { id } = await saveProduct(input);
    let p = await getProduct({ id }, { includeUnpublished: true });
    expect(p?.size_guide?.rows).toHaveLength(2);
    expect(p?.video_url).toBe("https://youtu.be/dQw4w9WgXcQ");
    await saveProduct({ ...productInputSchema.parse({ ...base, id, slug: p!.slug }), variants: p!.variants.map((v) => ({ ...v, colorHex: v.color_hex, isActive: v.is_active })) });
    p = await getProduct({ id }, { includeUnpublished: true });
    expect(p?.size_guide).toBeNull();
    expect(p?.video_url).toBe("");
  });
  it("refuses a product video that isn't YouTube or our own file", () => {
    expect(productInputSchema.safeParse({ ...base, videoUrl: "https://evil.com/x" }).success).toBe(false);
  });
});
