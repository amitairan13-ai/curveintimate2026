import "server-only";
import { sql, type Tx } from "./db";

/** Lowercased email if it looks valid, else null. */
export function cleanEmail(v: unknown): string | null {
  const e = typeof v === "string" ? v.trim().toLowerCase() : "";
  return e.length <= 160 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}

/** 10-digit Indian mobile (accepts +91 / 0 prefixes, spaces, dashes), else null. */
export function cleanPhone(v: unknown): string | null {
  const d = typeof v === "string" ? v.replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "") : "";
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export type SubscribeInput = {
  email?: string | null;
  phone?: string | null;
  name?: string;
  /** Agreed to offers & updates by email. */
  emailOptIn: boolean;
  /** Agreed to offers & updates by SMS / WhatsApp. */
  phoneOptIn: boolean;
  source: "footer" | "signup" | "checkout" | "favourite" | "account" | "admin";
  customerId?: string | null;
  ip?: string;
};

/**
 * Adds or updates a person on the list, found by email or phone. Opting in only ever adds
 * consent here; withdrawing goes through unsubscribe() / setPreferences(). Returns null if there
 * is neither a valid email nor phone.
 */
export async function subscribe(input: SubscribeInput): Promise<{ id: string; created: boolean } | null> {
  const email = cleanEmail(input.email);
  const phone = cleanPhone(input.phone);
  if (!email && !phone) return null;
  const name = (input.name ?? "").trim().slice(0, 100);
  const optIn = input.emailOptIn || input.phoneOptIn;
  const db = sql();

  return db.begin(async (tx) => {
    const found = await tx<{ id: string; email: string | null; phone: string | null }[]>`
      SELECT id, email, phone FROM subscribers
      WHERE ${email ? tx`email = ${email}` : tx`false`} OR ${phone ? tx`phone = ${phone}` : tx`false`}
      ORDER BY (email IS NOT DISTINCT FROM ${email}) DESC LIMIT 1 FOR UPDATE`;
    if (!found[0]) {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO subscribers (email, phone, name, email_opt_in, phone_opt_in, source, customer_id, consented_at, consent_ip)
        VALUES (${email}, ${phone}, ${name}, ${input.emailOptIn && !!email}, ${input.phoneOptIn && !!phone}, ${input.source},
          ${input.customerId ?? null}, ${optIn ? new Date() : null}, ${(input.ip ?? "").slice(0, 64)})
        ON CONFLICT DO NOTHING RETURNING id`;
      if (row) return { id: row.id, created: true };
      // A parallel request created it: fall through to update.
      return subscribeUpdate(tx, email, phone, name, input, optIn);
    }
    return subscribeUpdate(tx, email, phone, name, input, optIn, found[0]);
  });
}

async function subscribeUpdate(
  tx: Tx,
  email: string | null, phone: string | null, name: string, input: SubscribeInput, optIn: boolean,
  row?: { id: string; email: string | null; phone: string | null },
): Promise<{ id: string; created: boolean } | null> {
  const r = row ?? (await tx<{ id: string; email: string | null; phone: string | null }[]>`
    SELECT id, email, phone FROM subscribers WHERE ${email ? tx`email = ${email}` : tx`false`} OR ${phone ? tx`phone = ${phone}` : tx`false`} LIMIT 1 FOR UPDATE`)[0];
  if (!r) return null;
  // Only fill an empty email/phone if no other row already owns it.
  const addEmail = !r.email && email && !(await tx`SELECT 1 FROM subscribers WHERE email = ${email}`).length ? email : null;
  const addPhone = !r.phone && phone && !(await tx`SELECT 1 FROM subscribers WHERE phone = ${phone}`).length ? phone : null;
  await tx`
    UPDATE subscribers SET
      email = coalesce(email, ${addEmail}),
      phone = coalesce(phone, ${addPhone}),
      name = CASE WHEN ${name} <> '' THEN ${name} ELSE name END,
      email_opt_in = email_opt_in OR ${input.emailOptIn && !!(r.email || addEmail)},
      phone_opt_in = phone_opt_in OR ${input.phoneOptIn && !!(r.phone || addPhone)},
      customer_id = coalesce(customer_id, ${input.customerId ?? null}),
      consented_at = CASE WHEN ${optIn} THEN now() ELSE consented_at END,
      consent_ip = CASE WHEN ${optIn} THEN ${(input.ip ?? "").slice(0, 64)} ELSE consent_ip END,
      unsubscribed_at = CASE WHEN ${optIn} THEN NULL ELSE unsubscribed_at END,
      updated_at = now()
    WHERE id = ${r.id}`;
  return { id: r.id, created: false };
}

/** One-click unsubscribe from every channel. Returns the email/phone shown on the page. */
export async function unsubscribe(token: string): Promise<{ email: string | null; phone: string | null } | null> {
  if (!/^[0-9a-f]{36}$/.test(token)) return null;
  const [r] = await sql()<{ email: string | null; phone: string | null }[]>`
    UPDATE subscribers SET email_opt_in = false, phone_opt_in = false, unsubscribed_at = now(), updated_at = now()
    WHERE unsub_token = ${token} RETURNING email, phone`;
  return r ?? null;
}

export async function findByToken(token: string) {
  if (!/^[0-9a-f]{36}$/.test(token)) return null;
  const [r] = await sql()<{ email: string | null; phone: string | null; email_opt_in: boolean; phone_opt_in: boolean }[]>`
    SELECT email, phone, email_opt_in, phone_opt_in FROM subscribers WHERE unsub_token = ${token}`;
  return r ?? null;
}

/** A signed-in customer's current choices (by their account email). */
export async function getPreferences(email: string): Promise<{ email: boolean; phone: boolean }> {
  const [r] = await sql()<{ email_opt_in: boolean; phone_opt_in: boolean }[]>`
    SELECT email_opt_in, phone_opt_in FROM subscribers WHERE email = ${email.toLowerCase()}`;
  return { email: !!r?.email_opt_in, phone: !!r?.phone_opt_in };
}

/** Sets both choices exactly (used by the account page, where the customer can also opt out). */
export async function setPreferences(c: { id: string; email: string; phone: string; name: string }, prefs: { email: boolean; phone: boolean }, ip: string) {
  const res = await subscribe({ email: c.email, phone: c.phone, name: c.name, emailOptIn: false, phoneOptIn: false, source: "account", customerId: c.id, ip });
  if (!res) return;
  await sql()`
    UPDATE subscribers SET
      email_opt_in = ${prefs.email} AND email IS NOT NULL,
      phone_opt_in = ${prefs.phone} AND phone IS NOT NULL,
      consented_at = CASE WHEN ${prefs.email || prefs.phone} THEN now() ELSE consented_at END,
      unsubscribed_at = CASE WHEN ${prefs.email || prefs.phone} THEN NULL ELSE now() END,
      updated_at = now()
    WHERE id = ${res.id}`;
}

export type SubscriberRow = {
  id: string; email: string | null; phone: string | null; name: string; email_opt_in: boolean; phone_opt_in: boolean;
  source: string; consented_at: Date | null; unsubscribed_at: Date | null; created_at: Date; unsub_token: string;
};

export async function listSubscribers(opts: { q?: string; filter?: "email" | "phone" | "all" | "unsubscribed"; limit?: number } = {}): Promise<SubscriberRow[]> {
  const db = sql();
  const q = (opts.q ?? "").trim().toLowerCase();
  const like = `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const f = opts.filter ?? "all";
  return db<SubscriberRow[]>`
    SELECT id, email, phone, name, email_opt_in, phone_opt_in, source, consented_at, unsubscribed_at, created_at, unsub_token
    FROM subscribers
    WHERE ${f === "email" ? db`email_opt_in` : f === "phone" ? db`phone_opt_in` : f === "unsubscribed" ? db`NOT email_opt_in AND NOT phone_opt_in` : db`(email_opt_in OR phone_opt_in)`}
    ${q ? db`AND (lower(coalesce(email, '')) LIKE ${like} OR coalesce(phone, '') LIKE ${like} OR lower(name) LIKE ${like})` : db``}
    ORDER BY created_at DESC LIMIT ${opts.limit ?? 1000}`;
}

export async function subscriberCounts() {
  const [r] = await sql()`SELECT
    count(*) FILTER (WHERE email_opt_in)::int AS email,
    count(*) FILTER (WHERE phone_opt_in)::int AS phone,
    count(*) FILTER (WHERE email_opt_in OR phone_opt_in)::int AS total
    FROM subscribers`;
  return r as { email: number; phone: number; total: number };
}
