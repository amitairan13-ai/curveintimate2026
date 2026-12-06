// Applies db/migrations/*.sql in order, each in its own transaction, exactly once.
// Safe to run on every deploy: concurrent runs are serialised with an advisory lock.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  if (process.env.REQUIRE_DATABASE === "1") {
    console.error("[migrate] DATABASE_URL is not set");
    process.exit(1);
  }
  console.warn("[migrate] DATABASE_URL is not set — skipping migrations.");
  process.exit(0);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
const sql = postgres(url, { max: 1, onnotice: () => {}, prepare: false });

try {
  await sql`SELECT pg_advisory_lock(726354)`;
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
  const done = new Set((await sql`SELECT name FROM schema_migrations`).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let applied = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const body = await readFile(path.join(dir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`INSERT INTO schema_migrations (name) VALUES (${file})`;
    });
    console.log(`[migrate] applied ${file}`);
    applied++;
  }
  console.log(applied ? `[migrate] ${applied} migration(s) applied` : "[migrate] database is up to date");
} catch (err) {
  console.error("[migrate] failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql`SELECT pg_advisory_unlock(726354)`.catch(() => {});
  await sql.end({ timeout: 5 });
}
