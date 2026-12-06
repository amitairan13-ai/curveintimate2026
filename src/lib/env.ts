import "server-only";

/** Central, validated access to environment configuration. Never throws at import time. */
function read(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const env = {
  get databaseUrl() {
    const v = read("DATABASE_URL");
    if (!v) throw new Error("DATABASE_URL is not configured");
    return v;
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
  siteUrl: () => (read("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  razorpayKeyId: () => read("RAZORPAY_KEY_ID"),
  razorpayKeySecret: () => read("RAZORPAY_KEY_SECRET"),
  razorpayWebhookSecret: () => read("RAZORPAY_WEBHOOK_SECRET"),
  supabaseUrl: () => read("SUPABASE_URL")?.replace(/\/$/, ""),
  supabaseServiceKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseBucket: () => read("SUPABASE_BUCKET") ?? "product-images",
  uploadDir: () => read("UPLOAD_DIR") ?? ".uploads",
  cronSecret: () => read("CRON_SECRET"),
};

export function razorpayEnabled() {
  return Boolean(env.razorpayKeyId() && env.razorpayKeySecret());
}
