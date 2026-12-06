// Applies db/migrations/*.sql in order, each in its own transaction, exactly once.
// Safe to run on every deploy: concurrent runs are serialised with an advisory lock.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { describeDatabaseUrl, directConnectionProblem, explainDatabaseError, relatedSettingNames, resolveDatabaseUrl } from "../src/lib/database-url.mjs";

let url;
try {
  const r = resolveDatabaseUrl(process.env);
  url = r?.url;
  if (r) console.log(`[migrate] using ${r.source} → ${describeDatabaseUrl(r.url)}`);
} catch (e) {
  console.error(`[migrate] ${e.message}`);
  process.exit(1);
}
if (!url) {
  // On Vercel a missing database setting must stop the deploy, not ship a broken store.
  if (process.env.REQUIRE_DATABASE === "1" || process.env.VERCEL_ENV === "production") {
    const names = relatedSettingNames(process.env);
    console.error(`[migrate] Deployment environment: ${process.env.VERCEL_ENV ?? "unknown"}${process.env.VERCEL_TARGET_ENV ? ` (target ${process.env.VERCEL_TARGET_ENV})` : ""}`);
    console.error(`[migrate] Settings this build received (names only): ${names.length ? names.join(", ") : "NONE — no store settings reached this build"}`);
    console.error("[migrate] DATABASE_URL is not set for this deployment. In Vercel → this project → Settings → Environment Variables, add DATABASE_URL (Supabase → Connect → Transaction pooler, port 6543) with the Production box ticked, then redeploy.");
    process.exit(1);
  }
  console.warn("[migrate] DATABASE_URL is not set — skipping migrations.");
  process.exit(0);
}

const direct = directConnectionProblem(url);
if (direct) {
  console.error(`[migrate] ${direct}`);
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
const sql = postgres(url, { max: 1, onnotice: () => {}, prepare: false, connect_timeout: 20 });

try {
  // One transaction with a transaction-scoped lock: safe behind connection poolers (Supabase/Neon
  // port 6543), where a session lock could stay held on a pooled connection and block future deploys.
  // Either every pending migration applies, or none do.
  const applied = await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(726354)`;
    await tx`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    const done = new Set((await tx`SELECT name FROM schema_migrations`).map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    let count = 0;
    for (const file of files) {
      if (done.has(file)) continue;
      const body = await readFile(path.join(dir, file), "utf8");
      await tx.unsafe(body);
      await tx`INSERT INTO schema_migrations (name) VALUES (${file})`;
      console.log(`[migrate] applied ${file}`);
      count++;
    }
    return count;
  });
  console.log(applied ? `[migrate] ${applied} migration(s) applied` : "[migrate] database is up to date");
} catch (err) {
  const { problem, fix } = explainDatabaseError(err);
  console.error(`[migrate] failed (${problem}): ${err.message}`);
  console.error(`[migrate] How to fix: ${fix}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
