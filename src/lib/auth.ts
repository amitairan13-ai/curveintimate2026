import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { sql } from "./db";
import { env } from "./env";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "ci_admin";
const MAX_AGE = 60 * 60 * 24 * 7;

export type AdminSession = { id: string; email: string; name: string };

const key = () => new TextEncoder().encode(env.sessionSecret);

export async function createSession(admin: { id: string; email: string; token_version: number }) {
  const token = await new SignJWT({ email: admin.email, v: admin.token_version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(admin.id)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Full check: valid signature AND admin still exists AND token not revoked (password change bumps version). */
export async function getAdmin(): Promise<AdminSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const rows = await sql()<{ id: string; email: string; name: string; token_version: number }[]>`
      SELECT id, email, name, token_version FROM admin_users WHERE id = ${payload.sub}`;
    const admin = rows[0];
    if (!admin || admin.token_version !== payload.v) return null;
    return { id: admin.id, email: admin.email, name: admin.name };
  } catch {
    return null;
  }
}

/** Use at the top of every admin page, action and route. */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/**
 * Login. If no admin exists yet, the first login with ADMIN_EMAIL / ADMIN_PASSWORD from the
 * environment creates the owner account (so the owner never has to touch a database).
 */
export async function login(emailRaw: string, password: string): Promise<{ id: string; email: string; token_version: number } | null> {
  const email = emailRaw.trim().toLowerCase();
  const db = sql();
  const existing = await db<{ id: string; email: string; password_hash: string; token_version: number }[]>`
    SELECT id, email, password_hash, token_version FROM admin_users WHERE email = ${email}`;
  if (existing[0]) {
    return (await verifyPassword(password, existing[0].password_hash)) ? existing[0] : null;
  }
  const [{ count }] = await db<{ count: number }[]>`SELECT count(*)::int AS count FROM admin_users`;
  const bootEmail = env.adminEmail();
  const bootPassword = env.adminPassword();
  if (count === 0 && bootEmail && bootPassword && email === bootEmail && password === bootPassword) {
    const hash = await hashPassword(password);
    const rows = await db<{ id: string; email: string; token_version: number }[]>`
      INSERT INTO admin_users (email, password_hash) VALUES (${email}, ${hash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email, token_version`;
    return rows[0] ?? null;
  }
  // Equalise timing with the hash path to avoid revealing which emails exist.
  await verifyPassword(password, "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==");
  return null;
}

export async function changePassword(adminId: string, current: string, next: string): Promise<boolean> {
  const rows = await sql()<{ password_hash: string }[]>`SELECT password_hash FROM admin_users WHERE id = ${adminId}`;
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return false;
  const hash = await hashPassword(next);
  const updated = await sql()<{ id: string; email: string; token_version: number }[]>`
    UPDATE admin_users SET password_hash = ${hash}, token_version = token_version + 1
    WHERE id = ${adminId} RETURNING id, email, token_version`;
  await createSession(updated[0]);
  return true;
}
