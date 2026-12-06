import "server-only";
import { headers } from "next/headers";
import { sql } from "./db";

/** Fixed-window limiter stored in Postgres so it holds across serverless instances. Fails open on DB errors. */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const rows = await sql()<{ count: number }[]>`
      INSERT INTO rate_limits (key, window_start, count) VALUES (${key}, now(), 1)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE rate_limits.count + 1 END,
        window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE rate_limits.window_start END
      RETURNING count`;
    return (rows[0]?.count ?? 0) <= limit;
  } catch (err) {
    console.error("[rate-limit] check failed, allowing request:", err);
    return true;
  }
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}
