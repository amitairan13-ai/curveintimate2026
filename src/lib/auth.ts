import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { sql } from "./db";
import { env } from "./env";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "ci_admin";
const MAX_AGE = 60 * 60 * 24 * 7;

export type AdminSession = { id: string; email: string; name: string; role: "owner" | "staff" };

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
    const rows = await sql()<{ id: string; email: string; name: string; token_version: number; role: "owner" | "staff" }[]>`
      SELECT id, email, name, token_version, role FROM admin_users WHERE id = ${payload.sub}`;
    const admin = rows[0];
    if (!admin || admin.token_version !== payload.v) return null;
    // The ADMIN_EMAIL account is always the owner, whatever the table says.
    const role = admin.role === "staff" && admin.email !== env.adminEmail() ? "staff" : "owner";
    return { id: admin.id, email: admin.email, name: admin.name, role };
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

/** For owner-only areas (team, settings). Staff are sent back to the dashboard. */
export async function requireOwner(): Promise<AdminSession> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") redirect("/admin?denied=1");
  return admin;
}

type AdminRow = { id: string; email: string; token_version: number };
export type LoginResult =
  | { ok: true; admin: AdminRow }
  | { ok: false; reason: "bad" | "not_configured" | "email_mismatch" | "password_mismatch" };

const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

/**
 * Owner login.
 *  - First login: ADMIN_EMAIL / ADMIN_PASSWORD from Vercel create the owner account, so the owner
 *    never touches a database. Until an owner exists, failures say exactly what doesn't match.
 *  - Recovery: ADMIN_EMAIL / ADMIN_PASSWORD always work for that email, and reset its password.
 *    Whoever controls the hosting settings controls the store anyway; this means a forgotten
 *    password is never a lock-out.
 */
export async function login(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  const bootEmail = env.adminEmail();
  const bootPassword = env.adminPassword();
  // Phones sometimes add a trailing space; the Vercel value is already trimmed.
  const matchesBoot = Boolean(bootEmail && bootPassword && email === bootEmail && (password === bootPassword || password.trim() === bootPassword));
  const db = sql();

  const existing = await db<(AdminRow & { password_hash: string })[]>`
    SELECT id, email, password_hash, token_version FROM admin_users WHERE email = ${email}`;
  if (existing[0]) {
    const a = existing[0];
    if (await verifyPassword(password, a.password_hash)) return { ok: true, admin: { id: a.id, email: a.email, token_version: a.token_version } };
    if (matchesBoot) {
      const hash = await hashPassword(bootPassword!);
      const rows = await db<AdminRow[]>`
        UPDATE admin_users SET password_hash = ${hash}, token_version = token_version + 1
        WHERE id = ${a.id} RETURNING id, email, token_version`;
      if (rows[0]) return { ok: true, admin: rows[0] };
    }
    return { ok: false, reason: "bad" };
  }

  const [{ count }] = await db<{ count: number }[]>`SELECT count(*)::int AS count FROM admin_users`;
  if (count === 0) {
    if (!bootEmail || !bootPassword) return { ok: false, reason: "not_configured" };
    if (email !== bootEmail) {
      await verifyPassword(password, DUMMY_HASH);
      return { ok: false, reason: "email_mismatch" };
    }
    if (!matchesBoot) return { ok: false, reason: "password_mismatch" };
    const hash = await hashPassword(bootPassword);
    const rows = await db<AdminRow[]>`
      INSERT INTO admin_users (email, password_hash) VALUES (${email}, ${hash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email, token_version`;
    if (rows[0]) return { ok: true, admin: rows[0] };
    // Two first logins raced: the other one created the owner. Sign in normally.
    return login(emailRaw, password);
  }
  // Equalise timing with the hash path to avoid revealing which emails exist.
  await verifyPassword(password, DUMMY_HASH);
  return { ok: false, reason: "bad" };
}

/** Whether the owner login is ready, for /api/health. No secrets. */
export async function ownerLoginStatus(): Promise<{ owner_account: "created" | "not_created_yet"; admin_email_set: boolean; admin_password_set: boolean }> {
  const [{ count }] = await sql()<{ count: number }[]>`SELECT count(*)::int AS count FROM admin_users`;
  return { owner_account: count > 0 ? "created" : "not_created_yet", admin_email_set: Boolean(env.adminEmail()), admin_password_set: Boolean(env.adminPassword()) };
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
