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

/**
 * Finds and cleans the database URL. Returns undefined when none is set.
 * @param {Record<string, string | undefined>} env
 * @returns {{ url: string, source: string } | undefined}
 */
export function resolveDatabaseUrl(env) {
  for (const name of DATABASE_URL_NAMES) {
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
