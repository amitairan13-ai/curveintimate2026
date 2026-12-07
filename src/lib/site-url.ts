const FALLBACK = "http://localhost:3000";

/** Turns "curveintimate.com", "www.x.com/", "https://x.com/shop" into "https://x.com"; undefined if unusable. */
function clean(raw: string | undefined): string | undefined {
  let v = raw?.trim().replace(/^["']|["']$/g, "").trim();
  if (!v) return undefined;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return undefined;
    return u.origin;
  } catch {
    return undefined;
  }
}

/**
 * Public site address: NEXT_PUBLIC_SITE_URL if set, else the Vercel production domain, else localhost.
 * Always returns a valid absolute origin, so a mistyped setting can never crash the site.
 */
export function siteUrl(): string {
  return clean(process.env.NEXT_PUBLIC_SITE_URL) ?? clean(process.env.VERCEL_PROJECT_PRODUCTION_URL) ?? FALLBACK;
}
