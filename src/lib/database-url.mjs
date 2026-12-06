// Shared by the app (src/lib/env.ts) and the build-time migration script, so both read the
// database setting the same way. Plain JS so `node scripts/migrate.mjs` can import it directly.

/** Names checked in order. POSTGRES_URL is what the Supabase ↔ Vercel integration creates. */
export const DATABASE_URL_NAMES = ["DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL", "SUPABASE_DB_URL"];

/** Thrown when a database setting exists but is unusable. The message is safe to show: it never contains the URL. */
export class DatabaseUrlError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "DatabaseUrlError";
    this.code = code;
  }
}

const norm = (/** @type {string} */ n) => n.toUpperCase().replace(/[^A-Z0-9]/g, "");
const KNOWN = new Set(DATABASE_URL_NAMES.map(norm));
const PG_VALUE = /^\s*["']?(DATABASE_URL\s*=\s*)?postgres(ql)?:\/\//i;

/**
 * Setting names to try, in order: the exact known names, then misspelled variants of them
 * ("database_url", "DATABASE URL "), then any setting whose value is a postgres:// link.
 * @param {Record<string, string | undefined>} env
 */
function candidateNames(env) {
  const keys = Object.keys(env);
  const out = [...DATABASE_URL_NAMES];
  for (const k of keys) if (!out.includes(k) && KNOWN.has(norm(k))) out.push(k);
  for (const k of keys) if (!out.includes(k) && PG_VALUE.test(env[k] ?? "")) out.push(k);
  return out;
}

/**
 * Names (never values) of settings that look related to the database or Supabase, so a build log
 * can show what Vercel actually passed in.
 * @param {Record<string, string | undefined>} env
 */
export function relatedSettingNames(env) {
  return Object.keys(env)
    .filter((k) => /DATA|BASE|POSTGRES|SUPA|DB|PG|URL|ADMIN|SESSION/i.test(k) && !/^(npm_|VERCEL_|NEXT_RUNTIME|NODE_|PATH$|PWD$|HOME$|INIT_CWD)/.test(k))
    .map((k) => `${JSON.stringify(k)}${(env[k] ?? "").trim() ? "" : " (empty)"}`)
    .sort();
}

/**
 * Finds and cleans the database URL. Returns undefined when none is set.
 * @param {Record<string, string | undefined>} env
 * @returns {{ url: string, source: string } | undefined}
 */
export function resolveDatabaseUrl(env) {
  for (const name of candidateNames(env)) {
    let v = env[name]?.trim();
    if (!v) continue;
    // People often paste the value with quotes or as `DATABASE_URL=...`.
    v = v.replace(/^DATABASE_URL\s*=\s*/i, "").replace(/^["']|["']$/g, "").trim();
    if (/\[YOUR-PASSWORD\]|YOUR[-_ ]PASSWORD/i.test(v)) {
      throw new DatabaseUrlError("password_placeholder", `${name} still contains the [YOUR-PASSWORD] placeholder. Replace it (including the square brackets) with your real Supabase database password.`);
    }
    let parsed;
    try {
      parsed = new URL(v);
    } catch {
      throw new DatabaseUrlError("invalid_url", `${name} isn't a valid connection link. Copy it again from Supabase → Connect → Transaction pooler. If your password contains @ # / ? or %, reset it to letters and numbers only.`);
    }
    if (!/^postgres(ql)?:$/.test(parsed.protocol)) {
      throw new DatabaseUrlError("invalid_url", `${name} must start with postgresql:// (you may have pasted the https:// project URL instead).`);
    }
    // Integration-added parameters such as `supa=` or `pgbouncer=` are not Postgres settings and
    // would be rejected by the server. Keep only sslmode.
    for (const key of [...parsed.searchParams.keys()]) {
      if (key !== "sslmode") parsed.searchParams.delete(key);
    }
    return { url: parsed.toString(), source: name };
  }
  return undefined;
}

/**
 * Describes a database URL without its password, for logs.
 * @param {string} url
 */
export function describeDatabaseUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || "5432"} as ${decodeURIComponent(u.username) || "(no user)"}`;
  } catch {
    return "(unreadable)";
  }
}

/**
 * Supabase's "Direct connection" host (db.<ref>.supabase.co) is IPv6-only and unreachable from
 * Vercel, so a build would just hang. Returns a plain-language warning, or undefined.
 * @param {string} url
 */
export function directConnectionProblem(url) {
  try {
    const u = new URL(url);
    if (/^db\.[a-z0-9]+\.supabase\.co$/i.test(u.hostname)) {
      return "This is Supabase's 'Direct connection' link, which Vercel can't reach. In Supabase → Connect, choose 'Transaction pooler' instead (host ends in pooler.supabase.com, port 6543), put that in DATABASE_URL and redeploy.";
    }
  } catch {}
  return undefined;
}

/**
 * Turns a connection error into a plain-language problem and fix. Never includes secrets.
 * @param {unknown} err
 * @returns {{ problem: string, fix: string }}
 */
export function explainDatabaseError(err) {
  const e = /** @type {{ name?: string, code?: string, message?: string }} */ (err ?? {});
  const msg = String(e.message ?? "");
  if (e.name === "DatabaseUrlError") return { problem: String(e.code), fix: msg };
  if (/DATABASE_URL is not configured/.test(msg)) return { problem: "database_url_missing", fix: "Add DATABASE_URL in Vercel → Settings → Environment Variables (tick Production), then redeploy." };
  if (e.code === "28P01" || /password authentication failed/i.test(msg)) return { problem: "wrong_password", fix: "The database password inside DATABASE_URL is wrong. Copy it again from Supabase (or reset it there), update DATABASE_URL, then redeploy." };
  if (e.code === "ENOTFOUND" || e.code === "EAI_AGAIN") return { problem: "host_not_found", fix: "The address in DATABASE_URL is wrong. Copy the 'Transaction pooler' URI from Supabase → Connect." };
  if (e.code === "ENETUNREACH" || e.code === "EHOSTUNREACH" || e.code === "ECONNREFUSED") return { problem: "unreachable", fix: "The database address can't be reached from Vercel. Use the 'Transaction pooler' URI from Supabase → Connect (port 6543), not 'Direct connection'." };
  if (/tenant or user not found/i.test(msg)) return { problem: "wrong_user", fix: "The user name in DATABASE_URL doesn't match the pooler. Copy the full 'Transaction pooler' URI from Supabase → Connect (user looks like postgres.<project-id>)." };
  if (e.code === "ERR_INVALID_URL" || /Invalid URL/i.test(msg)) return { problem: "invalid_url", fix: "DATABASE_URL isn't a valid URL. If your password has special characters like @ # / ?, reset it in Supabase to letters and numbers only." };
  if (e.code === "CONNECT_TIMEOUT" || e.code === "ETIMEDOUT" || /timeout/i.test(msg)) return { problem: "timeout", fix: "The database didn't answer. Check the Supabase project isn't paused, and that DATABASE_URL is the 'Transaction pooler' link (port 6543)." };
  if (e.code === "42P01") return { problem: "tables_missing", fix: "Tables were not created. Redeploy in Vercel (Deployments → ⋯ → Redeploy); setup runs during the build." };
  return { problem: "unknown", fix: "Copy the 'Transaction pooler' link again from Supabase → Connect, update DATABASE_URL in Vercel, and redeploy. If it still fails, send the error line above to your developer." };
}

/**
 * Normalises the Supabase project URL. Accepts what people commonly paste instead:
 * the S3 endpoint (https://<ref>.storage.supabase.co/storage/v1/s3), any path, a bare ref.
 * @param {string | undefined} raw
 */
export function normalizeSupabaseUrl(raw) {
  let v = raw?.trim().replace(/^["']|["']$/g, "");
  if (!v) return undefined;
  if (/^[a-z0-9]{20}$/i.test(v)) return `https://${v.toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    const host = u.hostname.replace(/\.storage\.supabase\.co$/i, ".supabase.co");
    return `${u.protocol}//${host}${u.port ? `:${u.port}` : ""}`;
  } catch {
    return undefined;
  }
}
