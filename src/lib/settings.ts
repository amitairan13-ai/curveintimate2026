import "server-only";
import { z } from "zod";
import { sql } from "./db";
import { INDIA_SIZE_CHART, parseSizeGuide } from "./size-guide";
import type { SizeGuide } from "./types";

/** Everything the owner can change from Admin → Settings, with safe defaults. */
export const settingsSchema = z.object({
  brandName: z.string().trim().min(1).max(60).default("Curve Intimate"),
  tagline: z.string().trim().max(160).default("Lingerie made for every curve."),
  announcement: z.string().trim().max(160).default("Free shipping on orders above ₹999 · Easy size exchanges"),
  heroEyebrow: z.string().trim().max(80).default("New season"),
  heroTitle: z.string().trim().max(120).default("Comfort that fits. Lingerie that feels like you."),
  heroSubtitle: z.string().trim().max(240).default("Everyday bras, panties and sleepwear in inclusive sizes — with honest fit guidance on every piece."),
  heroImage: z.string().trim().max(500).default(""),
  heroCtaLabel: z.string().trim().max(40).default("Shop bestsellers"),
  heroCtaHref: z.string().trim().max(200).default("/shop"),
  contactEmail: z.string().trim().max(120).default("hello@curveintimate.com"),
  contactPhone: z.string().trim().max(30).default(""),
  whatsapp: z.string().trim().max(30).default(""),
  businessAddress: z.string().trim().max(300).default(""),
  instagram: z.string().trim().max(200).default(""),
  shippingFee: z.number().int().min(0).max(1_000_000).default(9900),
  freeShippingThreshold: z.number().int().min(0).max(100_000_000).default(99900),
  codEnabled: z.boolean().default(true),
  codFee: z.number().int().min(0).max(1_000_000).default(0),
  codMaxOrder: z.number().int().min(0).max(100_000_000).default(500000),
  dispatchDays: z.string().trim().max(60).default("1–2 business days"),
  deliveryDays: z.string().trim().max(60).default("3–7 business days"),
  returnsSummary: z.string().trim().max(300).default("Size exchange within 7 days on unworn items with tags. Panties and swimwear bottoms are non-returnable for hygiene reasons."),
  lowStockThreshold: z.number().int().min(0).max(1000).default(3),
  // Operations
  /** Google Analytics 4 measurement ID, e.g. G-ABC123XYZ. Empty = analytics off. */
  gaMeasurementId: z.string().trim().toUpperCase().max(20).refine((v) => v === "" || /^G-[A-Z0-9]{4,15}$/.test(v), "Use the GA4 Measurement ID, which looks like G-XXXXXXXXXX").default(""),
  /** Comma-separated emails that get alerts (new orders, favourites, low ratings). */
  teamEmails: z.string().trim().max(500).default(""),
  notifyFavourites: z.boolean().default(true),
  feedbackDelayDays: z.number().int().min(0).max(14).default(1),
  // Business details shown in the footer (Consumer Protection (E-Commerce) Rules, 2020)
  legalName: z.string().trim().max(120).default(""),
  gstin: z.string().trim().toUpperCase().max(15).refine((v) => v === "" || /^[0-9]{2}[A-Z0-9]{13}$/.test(v), "GSTIN is 15 characters, e.g. 27ABCDE1234F1Z5").default(""),
  grievanceName: z.string().trim().max(80).default(""),
  grievanceEmail: z.string().trim().max(120).default(""),
  grievancePhone: z.string().trim().max(30).default(""),
});

/** Valid emails from the comma/space separated team list. */
export function teamEmailList(s: Pick<SiteSettings, "teamEmails">): string[] {
  return [...new Set(s.teamEmails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))].slice(0, 20);
}

export type SiteSettings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: SiteSettings = settingsSchema.parse({});

/** Never throws: a broken DB or bad stored value falls back to defaults so the storefront stays up. */
export async function getSettings(): Promise<SiteSettings> {
  try {
    const rows = await sql()<{ value: unknown }[]>`SELECT value FROM settings WHERE key = 'site'`;
    const stored = rows[0]?.value;
    if (!stored || typeof stored !== "object") return DEFAULT_SETTINGS;
    // Validate field by field so one bad value cannot wipe the rest.
    const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    const shape = settingsSchema.shape;
    for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
      const field = shape[k as keyof typeof shape];
      if (!field) continue;
      const parsed = field.safeParse(v);
      if (parsed.success) merged[k] = parsed.data;
    }
    return merged as SiteSettings;
  } catch (err) {
    console.error("[settings] falling back to defaults:", err);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(next: SiteSettings) {
  const value = settingsSchema.parse(next);
  await sql()`
    INSERT INTO settings (key, value, updated_at) VALUES ('site', ${sql().json(value)}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/* ---------- Store-wide size chart (Admin → Size chart) ---------- */

/**
 * The store's default size chart, shown on the Fit guide page and on any product whose own
 * product/category has no chart. Before the owner saves one, the built-in India chart is used.
 * Never throws.
 */
export async function getStoreSizeGuide(): Promise<SizeGuide | null> {
  try {
    const rows = await sql()<{ value: unknown }[]>`SELECT value FROM settings WHERE key = 'size_chart'`;
    if (!rows.length) return INDIA_SIZE_CHART;
    const v = rows[0].value as { guide?: unknown } | null;
    return parseSizeGuide(v?.guide);
  } catch (err) {
    console.error("[size chart] falling back to default:", err);
    return INDIA_SIZE_CHART;
  }
}

/** `null` = the owner removed the store chart on purpose (stored, so the default doesn't come back). */
export async function saveStoreSizeGuide(guide: SizeGuide | null) {
  await sql()`
    INSERT INTO settings (key, value, updated_at) VALUES ('size_chart', ${sql().json({ guide })}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}
