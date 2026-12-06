import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

/** Names the failure class (never secrets) so the owner can fix configuration without a developer. */
function diagnose(err: unknown): { problem: string; fix: string } {
  const e = err as { name?: string; code?: string; message?: string };
  const msg = String(e?.message ?? "");
  if (e?.name === "DatabaseUrlError") return { problem: String(e.code), fix: msg };
  if (/DATABASE_URL is not configured/.test(msg)) return { problem: "database_url_missing", fix: "Add DATABASE_URL in Vercel → Settings → Environment Variables, then redeploy." };
  if (e?.code === "28P01" || /password authentication failed/i.test(msg)) return { problem: "wrong_password", fix: "The database password inside DATABASE_URL is wrong. Copy it again from Supabase (or reset it there), update DATABASE_URL, then redeploy." };
  if (e?.code === "ENOTFOUND" || e?.code === "EAI_AGAIN") return { problem: "host_not_found", fix: "The address in DATABASE_URL is wrong. Copy the 'Transaction pooler' URI from Supabase → Connect." };
  if (e?.code === "XX000" && /tenant or user not found/i.test(msg)) return { problem: "wrong_user", fix: "The user name in DATABASE_URL doesn't match the pooler. Copy the full 'Transaction pooler' URI from Supabase → Connect." };
  if (e?.code === "ERR_INVALID_URL" || /Invalid URL/i.test(msg)) return { problem: "invalid_url", fix: "DATABASE_URL isn't a valid URL. If your password has special characters like @ # / ?, reset it in Supabase to letters and numbers only." };
  if (e?.code === "CONNECT_TIMEOUT" || e?.code === "ETIMEDOUT" || /timeout/i.test(msg)) return { problem: "timeout", fix: "The database didn't answer. Check the Supabase project isn't paused." };
  if (e?.code === "42P01") return { problem: "tables_missing", fix: "Tables were not created. Redeploy in Vercel (Deployments → ⋯ → Redeploy); setup runs during the build." };
  return { problem: "unknown", fix: "Check Vercel → Logs for '[health]' entries." };
}

export async function GET() {
  try {
    await sql()`SELECT 1 FROM products LIMIT 1`;
    return NextResponse.json({ ok: true, db: "up" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[health]", err);
    return NextResponse.json({ ok: false, db: "down", ...diagnose(err) }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
