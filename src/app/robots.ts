import { siteUrl } from "@/lib/site-url";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/bag", "/checkout", "/order", "/track", "/account"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
