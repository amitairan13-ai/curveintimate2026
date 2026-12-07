// Size chart rules shared by the admin editor, server actions and the storefront.
import { z } from "zod";
import type { SizeGuide } from "./types";

/** The store's own India-specific lingerie chart. Used until the owner changes it. */
export const INDIA_SIZE_CHART: SizeGuide = {
  unit: "inches",
  columns: ["Indian size", "Bust", "Waist", "Hips"],
  rows: [
    ["L (38)", "36–38", "28–30", "38–40"],
    ["XL (40)", "38–40", "30–32", "40–42"],
    ["2XL (42)", "40–42", "32–34", "42–44"],
    ["3XL (44)", "42–44", "34–36", "44–46"],
    ["4XL (46)", "44–48", "36–40", "46–50"],
    ["5XL (48–50)", "48–52", "40–44", "50–54"],
  ],
  notes: "The measurements represent the comfortable stretch fit of the garment. If between sizes, size up for a relaxed fit.",
  image: null,
  video: null,
};

export const BRA_TEMPLATE: SizeGuide = { unit: "cm", columns: ["Size", "Underbust", "Bust"], rows: [["32B", "68–72", "82–84"], ["34B", "73–77", "87–89"], ["34C", "73–77", "89–91"], ["36C", "78–82", "94–96"], ["38D", "83–87", "101–103"]], notes: "Edit these rows to match your own garment measurements.", image: null, video: null };
export const PANTY_TEMPLATE: SizeGuide = { unit: "cm", columns: ["Size", "Waist", "Hips"], rows: [["S", "66–71", "89–94"], ["M", "71–76", "94–99"], ["L", "76–84", "99–107"], ["XL", "84–92", "107–115"], ["XXL", "92–100", "115–123"]], notes: "Edit these rows to match your own garment measurements.", image: null, video: null };

/** Our own uploads (Supabase public URL or local /media/) — any https URL is accepted for images. */
const isMediaUrl = (u: string) => u.startsWith("/media/") || /^https:\/\/[^\s"'<>]+$/.test(u);

export type VideoSource = { kind: "youtube"; id: string } | { kind: "file"; url: string };

/** Understands YouTube links (watch, youtu.be, shorts, embed) and direct video files we host. */
export function parseVideo(raw: string | null | undefined): VideoSource | null {
  const v = raw?.trim();
  if (!v) return null;
  try {
    const u = new URL(v, "http://local");
    const host = u.hostname.replace(/^(www|m)\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = u.searchParams.get("v") ?? (/^\/(shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[2] ?? null);
    }
    if (id) return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? { kind: "youtube", id } : null;
  } catch {
    return null;
  }
  if (isMediaUrl(v) && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(v)) return { kind: "file", url: v };
  return null;
}

export const VIDEO_LINK_HELP = "Upload an MP4 video, or paste a YouTube link (youtube.com or youtu.be).";

const videoField = z
  .string().trim().max(600)
  .refine((v) => v === "" || parseVideo(v) !== null, VIDEO_LINK_HELP)
  .nullable().default(null)
  .transform((v) => (v ? v : null));

const cell = z.string().trim().max(40);

/** Validates and tidies a chart from the admin. Returns null when nothing is filled in. */
export const sizeGuideSchema = z
  .object({
    unit: z.string().trim().max(10).default("cm"),
    columns: z.array(cell).max(10).default([]),
    rows: z.array(z.array(cell).max(10)).max(40).default([]),
    notes: z.string().trim().max(500).default(""),
    image: z.string().trim().max(600).refine((u) => u === "" || isMediaUrl(u), "Invalid chart image").nullable().default(null).transform((v) => v || null),
    video: videoField,
  })
  .nullable()
  .transform((g): SizeGuide | null => {
    if (!g) return null;
    const rows = g.rows.map((r) => g.columns.map((_, i) => r[i] ?? "")).filter((r) => r.some(Boolean));
    const hasTable = g.columns.some(Boolean) && rows.length > 0;
    if (!hasTable && !g.image && !g.video) return null;
    return { unit: g.unit || "cm", columns: hasTable ? g.columns : [], rows: hasTable ? rows : [], notes: g.notes, image: g.image, video: g.video };
  });

/** Lenient reader for stored JSON: never throws, drops anything malformed. */
export function parseSizeGuide(v: unknown): SizeGuide | null {
  if (!v || typeof v !== "object") return null;
  const g = v as Record<string, unknown>;
  const columns = Array.isArray(g.columns) ? g.columns.map(String) : [];
  const rows = Array.isArray(g.rows) ? g.rows.filter(Array.isArray).map((r) => (r as unknown[]).map(String)) : [];
  const image = typeof g.image === "string" && isMediaUrl(g.image) ? g.image : null;
  const video = typeof g.video === "string" && parseVideo(g.video) ? g.video : null;
  const hasTable = columns.length > 0 && rows.length > 0;
  if (!hasTable && !image && !video) return null;
  return {
    unit: typeof g.unit === "string" ? g.unit : "cm",
    columns: hasTable ? columns : [],
    rows: hasTable ? rows : [],
    notes: typeof g.notes === "string" ? g.notes : "",
    image,
    video,
  };
}
