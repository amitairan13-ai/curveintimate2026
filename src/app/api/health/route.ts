import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { explainDatabaseError as diagnose } from "@/lib/database-url.mjs";

export async function GET() {
  try {
    await sql()`SELECT 1 FROM products LIMIT 1`;
    return NextResponse.json({ ok: true, db: "up" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[health]", err);
    return NextResponse.json({ ok: false, db: "down", ...diagnose(err) }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
