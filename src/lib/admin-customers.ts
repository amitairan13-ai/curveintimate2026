import "server-only";
import { sql } from "./db";

export type CustomerRow = {
  id: string; email: string; name: string; phone: string;
  address1: string; address2: string; city: string; state: string; pincode: string;
  created_at: Date; last_login_at: Date | null; orders: number; spent: number;
};

/** Signed-up customers with their saved details and order totals (cancelled / unpaid orders excluded). */
export async function listCustomers(q = "", limit = 500): Promise<CustomerRow[]> {
  const db = sql();
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await db`
    SELECT c.id, c.email, c.name, c.phone,
      coalesce(c.address->>'address1', '') AS address1, coalesce(c.address->>'address2', '') AS address2,
      coalesce(c.address->>'city', '') AS city, coalesce(c.address->>'state', '') AS state, coalesce(c.address->>'pincode', '') AS pincode,
      c.created_at, c.last_login_at,
      count(o.id)::int AS orders, coalesce(sum(o.total), 0)::bigint AS spent
    FROM customers c
    LEFT JOIN orders o ON o.customer_id = c.id AND o.status NOT IN ('pending_payment', 'cancelled', 'returned', 'refunded')
    WHERE true ${q ? db`AND (lower(c.name) LIKE ${like} OR c.email LIKE ${like} OR c.phone LIKE ${like})` : db``}
    GROUP BY c.id
    ORDER BY c.created_at DESC
    LIMIT ${limit}`;
  return rows.map((r) => ({ ...r, spent: Number(r.spent) })) as unknown as CustomerRow[];
}

export async function customerCount(): Promise<number> {
  const [r] = await sql()`SELECT count(*)::int AS n FROM customers`;
  return r.n as number;
}
