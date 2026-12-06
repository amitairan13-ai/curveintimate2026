import "server-only";
import { normalizeSupabaseUrl, resolveDatabaseUrl } from "./database-url.mjs";

/** Central, validated access to environment configuration. Never throws at import time. */
function read(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const env = {
  get databaseUrl() {
    const r = resolveDatabaseUrl(process.env);
    if (!r) throw new Error("DATABASE_URL is not configured");
    return r.url;
  },
  get sessionSecret() {
    const v = read("SESSION_SECRET");
    if (v && v.length >= 32) return v;
    if (process.env.NODE_ENV === "production") {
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
};

export function razorpayEnabled() {
  return Boolean(env.razorpayKeyId() && env.razorpayKeySecret());
}
