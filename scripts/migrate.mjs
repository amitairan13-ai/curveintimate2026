// Applies db/migrations/*.sql in order, each in its own transaction, exactly once.
// Safe to run on every deploy: concurrent runs are serialised with an advisory lock.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { describeDatabaseUrl, explainDatabaseError, poolerCandidates, relatedSettingNames, resolveDatabaseUrl, supabaseDirectRef } from "../src/lib/database-url.mjs";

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

const directRef = supabaseDirectRef(url);
if (directRef) {
  // Vercel can't reach Supabase's IPv6-only Direct connection host. Find this project's
  // Transaction pooler instead, and record its address (never the password) for the app.
  console.log("[migrate] DATABASE_URL is Supabase's 'Direct connection' link, which Vercel can't reach. Finding this project's Transaction pooler…");
  const found = await findPooler(url);
  if (!found) {
    console.error("[migrate] Couldn't find the Transaction pooler for this project (answers above).");
    console.error("[migrate] How to fix: In Supabase → Connect → Connection String, change 'Method' to 'Transaction pooler', copy that link (port 6543), put it in DATABASE_URL with your password, and redeploy.");
    process.exit(1);
  }
  if (found.error) {
    const { problem, fix } = explainDatabaseError(found.error);
    console.error(`[migrate] Found the pooler at ${found.host}, but the database refused the login (${problem}): ${found.error.message}`);
    console.error(`[migrate] How to fix: ${fix}`);
    process.exit(1);
  }
  url = found.url;
  const generated = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "generated");
  await mkdir(generated, { recursive: true });
  await writeFile(path.join(generated, "db-pooler.json"), JSON.stringify({ ref: directRef, host: found.host, port: 6543 }) + "\n");
  console.log(`[migrate] using Transaction pooler ${found.host}:6543 (saved for the live site)`);
}

/**
 * Tries every pooler location in parallel and only trusts definite answers: a successful login,
 * or a "password authentication failed" (which means this location does host the project).
 * Anything else (unknown tenant, refused, reset, timeout) means "not here".
 * @param {string} directUrl
 * @returns {Promise<{ host: string, url: string, error?: any } | undefined>}
 */
async function findPooler(directUrl) {
  const results = await Promise.all(
    poolerCandidates(directUrl).map(async (candidate) => {
      const host = new URL(candidate).hostname;
      const probe = postgres(candidate, { max: 1, prepare: false, connect_timeout: 15, onnotice: () => {} });
      try {
        await probe`SELECT 1`;
        return { host, url: candidate, ok: true };
      } catch (error) {
        return { host, url: candidate, ok: false, error };
      } finally {
        await probe.end({ timeout: 2 }).catch(() => {});
      }
    }),
  );
  const success = results.find((r) => r.ok);
  if (success) return { host: success.host, url: success.url };
  const auth = results.find((r) => r.error?.code === "28P01" || /password authentication failed/i.test(r.error?.message ?? ""));
  if (auth) return { host: auth.host, url: auth.url, error: auth.error };
  // Show each distinct answer once, rarest first: the odd one out is usually the real location.
  const seen = new Map();
  for (const r of results) {
    const key = `${r.error?.code ?? "?"}: ${String(r.error?.message ?? "").slice(0, 160)}`;
    const entry = seen.get(key) ?? { host: r.host, count: 0 };
    entry.count++;
    seen.set(key, entry);
  }
  for (const [msg, { host, count }] of [...seen].sort((a, b) => a[1].count - b[1].count).slice(0, 6)) {
    console.error(`[migrate]   ${host}${count > 1 ? ` (+${count - 1} more)` : ""} → ${msg}`);
  }
  return undefined;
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
