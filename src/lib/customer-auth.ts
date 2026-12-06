import "server-only";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { sql } from "./db";
import { env } from "./env";
import { hashPassword, verifyPassword } from "./password";

/**
 * Customer accounts. Separate cookie and token audience from the owner's admin session, so a
 * customer token can never be used for the admin area (and vice versa).
 */
export const CUSTOMER_COOKIE = "ci_customer";
const AUDIENCE = "customer";
const MAX_AGE = 60 * 60 * 24 * 30;
const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export type SavedAddress = { address1?: string; address2?: string; city?: string; state?: string; pincode?: string };
export type Customer = { id: string; email: string; name: string; phone: string; address: SavedAddress };

type Row = Customer & { token_version: number; password_hash?: string };

const key = () => new TextEncoder().encode(env.sessionSecret);

export async function createCustomerSession(c: { id: string; token_version: number }) {
  const token = await new SignJWT({ v: c.token_version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(c.id)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroyCustomerSession() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}

/** Signed-in customer, or null. Never throws: a database hiccup just shows the shop signed out. */
export async function getCustomer(): Promise<Customer | null> {
  try {
    const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"], audience: AUDIENCE });
    if (!payload.sub) return null;
    const rows = await sql()<Row[]>`
      SELECT id, email, name, phone, address, token_version FROM customers WHERE id = ${payload.sub}`;
    const c = rows[0];
    if (!c || c.token_version !== payload.v) return null;
    return { id: c.id, email: c.email, name: c.name, phone: c.phone, address: c.address ?? {} };
  } catch {
    return null;
  }
}

export class AccountError extends Error {}

export async function signUp(input: { name: string; email: string; phone: string; password: string }): Promise<{ id: string; token_version: number }> {
  const hash = await hashPassword(input.password);
  const rows = await sql()<{ id: string; token_version: number }[]>`
    INSERT INTO customers (email, password_hash, name, phone, last_login_at)
    VALUES (${input.email}, ${hash}, ${input.name}, ${input.phone}, now())
    ON CONFLICT (email) DO NOTHING
    RETURNING id, token_version`;
  if (!rows[0]) throw new AccountError("An account with this email already exists. Please sign in instead.");
  return rows[0];
}

export async function signIn(emailRaw: string, password: string): Promise<{ id: string; token_version: number } | null> {
  const email = emailRaw.trim().toLowerCase();
  const rows = await sql()<{ id: string; password_hash: string; token_version: number }[]>`
    SELECT id, password_hash, token_version FROM customers WHERE email = ${email}`;
  const c = rows[0];
  // Always run one hash so response time doesn't reveal which emails have accounts.
  const ok = await verifyPassword(password, c?.password_hash ?? DUMMY_HASH);
  if (!c || !ok) return null;
  await sql()`UPDATE customers SET last_login_at = now() WHERE id = ${c.id}`;
  return { id: c.id, token_version: c.token_version };
}

export async function updateProfile(id: string, p: { name: string; phone: string; address: SavedAddress }) {
  await sql()`UPDATE customers SET name = ${p.name}, phone = ${p.phone}, address = ${sql().json(p.address)}, updated_at = now()
    WHERE id = ${id}`;
}

/** Changing the password signs the customer out everywhere else. */
export async function changeCustomerPassword(id: string, current: string, next: string): Promise<boolean> {
  const rows = await sql()<{ password_hash: string }[]>`SELECT password_hash FROM customers WHERE id = ${id}`;
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return false;
  const hash = await hashPassword(next);
  const updated = await sql()<{ id: string; token_version: number }[]>`
    UPDATE customers SET password_hash = ${hash}, token_version = token_version + 1, updated_at = now()
    WHERE id = ${id} RETURNING id, token_version`;
  await createCustomerSession(updated[0]);
  return true;
}

/** After a signed-in order, keep the phone and address for next time if none were saved yet. */
export async function rememberCheckoutDetails(
  c: Customer,
  d: { name: string; phone: string; address1: string; address2: string; city: string; state: string; pincode: string },
) {
  const hasAddress = Boolean(c.address.address1 && c.address.pincode);
  if (hasAddress && c.phone && c.name) return;
  await updateProfile(c.id, {
    name: c.name || d.name,
    phone: c.phone || d.phone,
    address: hasAddress ? c.address : { address1: d.address1, address2: d.address2, city: d.city, state: d.state, pincode: d.pincode },
  });
}

export type AccountOrder = { id: string; order_number: string; status: string; total: number; created_at: Date; item_count: number };

export async function listCustomerOrders(customerId: string): Promise<AccountOrder[]> {
  return sql()<AccountOrder[]>`
    SELECT o.id, o.order_number, o.status, o.total, o.created_at,
      coalesce((SELECT sum(quantity)::int FROM order_items i WHERE i.order_id = o.id), 0) AS item_count
    FROM orders o WHERE o.customer_id = ${customerId}
    ORDER BY o.created_at DESC LIMIT 100`;
}

/** Only a safe relative path inside the shop is allowed as a post-login destination. */
export function safeNext(next: unknown, fallback = "/account"): string {
  const n = typeof next === "string" ? next : "";
  return /^\/(?!\/)(?!\\)[^\s]*$/.test(n) && !n.startsWith("/admin") && !n.startsWith("/api") ? n : fallback;
}
