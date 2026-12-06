import "server-only";
import postgres from "postgres";
import { env } from "./env";

type Sql = postgres.Sql;

// Reuse one pool across hot reloads in dev and across invocations in a warm serverless instance.
const g = globalThis as unknown as { __ciSql?: Sql };

function create(): Sql {
  return postgres(env.databaseUrl, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    // Transaction poolers (Supabase/Neon pgbouncer, port 6543) do not support prepared statements.
    prepare: false,
    onnotice: () => {},
    transform: { undefined: null },
  });
}

export function sql(): Sql {
  if (!g.__ciSql) g.__ciSql = create();
  return g.__ciSql;
}

export type { Sql };
export type Tx = postgres.TransactionSql;
