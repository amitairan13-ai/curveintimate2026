import "server-only";
import { sql } from "./db";
import { env } from "./env";
import { hashPassword } from "./password";

export type TeamMember = { id: string; email: string; name: string; role: "owner" | "staff"; created_at: Date };

export async function listTeam(): Promise<TeamMember[]> {
  const rows = await sql()<TeamMember[]>`SELECT id, email, name, role, created_at FROM admin_users ORDER BY (role = 'owner') DESC, created_at`;
  const boot = env.adminEmail();
  return rows.map((r) => (r.email === boot ? { ...r, role: "owner" as const } : r));
}

export class TeamError extends Error {}

/** Adds a staff login. Staff can run the shop day to day, but not change settings, the team, or download contact lists. */
export async function addStaff(input: { email: string; name: string; password: string }): Promise<TeamMember> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 160) throw new TeamError("Enter a valid email address.");
  if (input.password.length < 10 || input.password.length > 200) throw new TeamError("The password must be at least 10 characters.");
  const name = input.name.trim().slice(0, 80) || email.split("@")[0];
  const hash = await hashPassword(input.password);
  const [row] = await sql()<TeamMember[]>`
    INSERT INTO admin_users (email, name, password_hash, role) VALUES (${email}, ${name}, ${hash}, 'staff')
    ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role, created_at`;
  if (!row) throw new TeamError("Someone with this email already has a login.");
  return row;
}

/** Removes a staff login. Their open sessions end immediately (the session check looks the user up). */
export async function removeStaff(id: string, actorId: string): Promise<string> {
  if (id === actorId) throw new TeamError("You can't remove yourself.");
  const [row] = await sql()<{ email: string }[]>`
    DELETE FROM admin_users WHERE id = ${id} AND role = 'staff' AND email <> ${env.adminEmail() ?? ""} RETURNING email`;
  if (!row) throw new TeamError("Only staff logins can be removed.");
  return row.email;
}
