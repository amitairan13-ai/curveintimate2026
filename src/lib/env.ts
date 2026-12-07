import "server-only";
import { createHash } from "node:crypto";
import { normalizeSupabaseUrl, resolveDatabaseUrl, supabaseDirectRef, withPoolerHost } from "./database-url.mjs";
import pooler from "./generated/db-pooler.json";

/** Central, validated access to environment configuration. Never throws at import time. */
function read(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

let warnedSecret = false;

export const env = {
  get databaseUrl() {
    const r = resolveDatabaseUrl(process.env);
    if (!r) throw new Error("DATABASE_URL is not configured");
    // If the owner pasted Supabase's Direct connection link, use the pooler the build found for it.
    const p = pooler as { ref?: string; host?: string; port?: number };
    if (p.ref && p.host && p.port && supabaseDirectRef(r.url) === p.ref) {
      return withPoolerHost(r.url, { ref: p.ref, host: p.host, port: p.port });
    }
    return r.url;
  },
  get sessionSecret() {
    const v = read("SESSION_SECRET");
    if (v && v.length >= 32) return v;
    if (process.env.NODE_ENV === "production") {
      // Missing or too short: derive a stable secret from the database URL (which contains the
      // database password, so it is equally private) instead of breaking every login.
      const db = resolveDatabaseUrl(process.env)?.url;
      if (db) {
        if (!warnedSecret) { warnedSecret = true; console.warn("[env] SESSION_SECRET is missing or shorter than 32 characters; using a secret derived from DATABASE_URL. Set SESSION_SECRET in Vercel for best practice."); }
        return createHash("sha256").update(`curveintimate-session:${v ?? ""}:${db}`).digest("base64url");
      }
      throw new Error("SESSION_SECRET must be set to at least 32 characters in production");
    }
    return "dev-only-insecure-session-secret-change-me-please";
  },
  adminEmail: () => read("ADMIN_EMAIL")?.toLowerCase(),
  adminPassword: () => read("ADMIN_PASSWORD"),
  razorpayKeyId: () => read("RAZORPAY_KEY_ID"),
  razorpayKeySecret: () => read("RAZORPAY_KEY_SECRET"),
  razorpayWebhookSecret: () => read("RAZORPAY_WEBHOOK_SECRET"),
  supabaseUrl: () => normalizeSupabaseUrl(read("SUPABASE_URL") ?? read("NEXT_PUBLIC_SUPABASE_URL")),
  supabaseServiceKey: () => read("SUPABASE_SERVICE_ROLE_KEY") ?? read("SUPABASE_SECRET_KEY"),
  supabaseBucket: () => read("SUPABASE_BUCKET") ?? "product-images",
  uploadDir: () => read("UPLOAD_DIR") ?? ".uploads",
  cronSecret: () => read("CRON_SECRET"),
  /** Email sending (resend.com). Without a key, emails wait in the outbox and alerts stay in the dashboard. */
  resendApiKey: () => read("RESEND_API_KEY"),
  /** e.g. "Curve Intimate <hello@curveintimate.com>" — the domain must be verified in Resend. */
  emailFrom: () => read("EMAIL_FROM"),
  /** Optional fallback for the Google Analytics ID set in Admin → Settings. */
  gaId: () => read("NEXT_PUBLIC_GA_ID"),
};

export function razorpayEnabled() {
  return Boolean(env.razorpayKeyId() && env.razorpayKeySecret());
}
