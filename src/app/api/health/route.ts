import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ownerLoginStatus } from "@/lib/auth";
import { env } from "@/lib/env";
import { storageDriver } from "@/lib/storage";
import { explainDatabaseError as diagnose } from "@/lib/database-url.mjs";

export async function GET() {
  try {
    await sql()`SELECT 1 FROM products LIMIT 1`;
    // Setup checklist for the owner. Yes/no only — never values.
    const owner = await ownerLoginStatus().catch(() => null);
    const secret = (process.env.SESSION_SECRET ?? "").trim().length >= 32;
    const setup = {
      ...owner,
      session_secret: secret ? "set" : "missing (using a fallback, logins still work)",
      photo_storage: storageDriver() === "supabase" ? "supabase" : process.env.VERCEL ? "NOT SET UP: add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel" : "local disk",
      database_setting: env.databaseUrl ? "set" : "missing",
      email_sending: env.resendApiKey() && env.emailFrom() ? "set" : "NOT SET UP: add RESEND_API_KEY and EMAIL_FROM in Vercel (emails wait in a queue until then)",
      cron_secret: env.cronSecret() ? "set" : "optional (daily job still runs)",
    };
    return NextResponse.json({ ok: true, db: "up", setup }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[health]", err);
    return NextResponse.json({ ok: false, db: "down", ...diagnose(err) }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
