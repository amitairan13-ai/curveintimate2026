import "server-only";
import postgres from "postgres";
import { waitUntil } from "@vercel/functions";
import { env } from "./env";

type Sql = postgres.Sql;

/**
 * Connections are closed after this many idle seconds. Kept short because serverless instances
 * are paused between visits: a connection left open across a pause goes stale, and the next
 * query on it would hang instead of failing.
 */
const IDLE_SECONDS = 5;

// Reuse one pool across hot reloads in dev and across invocations in a warm serverless instance.
const g = globalThis as unknown as { __ciSql?: Sql; __ciIdle?: { timer: ReturnType<typeof setTimeout>; done: () => void } };

function create(): Sql {
  return postgres(env.databaseUrl, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: IDLE_SECONDS,
    // Recycle long-lived connections too, so none outlives a pooler-side restart.
    max_lifetime: 60 * 10,
    connect_timeout: 10,
    // Transaction poolers (Supabase/Neon pgbouncer, port 6543) do not support prepared statements.
    prepare: false,
    onnotice: () => {},
    transform: { undefined: null },
  });
}

/**
 * Same technique as Vercel's attachDatabasePool: keep the instance awake until idle connections
 * have been closed, so it is never paused holding a connection that will be dead on resume.
 * One timer per instance, extended on every use; a no-op outside Vercel.
 */
function holdUntilIdle() {
  if (!process.env.VERCEL_REGION) return;
  try {
    const prev = g.__ciIdle;
    if (prev) { clearTimeout(prev.timer); prev.done(); }
    // Idle timeout + room for a slow query to finish before its connection starts idling.
    const p = new Promise<void>((resolve) => {
      const timer = setTimeout(() => { if (g.__ciIdle?.timer === timer) g.__ciIdle = undefined; resolve(); }, (IDLE_SECONDS + 10) * 1000);
      g.__ciIdle = { timer, done: resolve };
    });
    waitUntil(p);
  } catch {
    // Never let keep-alive bookkeeping break a request.
  }
}

export function sql(): Sql {
  if (!g.__ciSql) g.__ciSql = create();
  holdUntilIdle();
  return g.__ciSql;
}

export type { Sql };
export type Tx = postgres.TransactionSql;
