import "server-only";
import { sql } from "./db";
import { enqueueEmail, esc, kickOutbox, layout } from "./email";
import { env } from "./env";
import { getSettings, teamEmailList } from "./settings";

export type AdminAlert = {
  kind: "order" | "favourite" | "feedback" | "subscriber" | "system";
  title: string;
  body?: string;
  /** Admin path to act on it, e.g. /admin/orders/<id>. */
  link?: string;
  /** Same key = same alert; repeats are ignored. */
  dedupeKey?: string;
  /** Also email the team (Settings → Team alert emails, else the owner's email). */
  email?: boolean;
};

/** Who gets alert emails: the team list, or the owner when the list is empty. */
export async function alertRecipients(): Promise<string[]> {
  const list = teamEmailList(await getSettings());
  if (list.length) return list;
  const owner = env.adminEmail();
  return owner ? [owner] : [];
}

/**
 * Records an alert in the dashboard and optionally emails the team.
 * Never throws: an alert must never break the customer's action that caused it.
 */
export async function notifyAdmin(a: AdminAlert): Promise<void> {
  try {
    const rows = await sql()`
      INSERT INTO admin_notifications (kind, title, body, link, dedupe_key)
      VALUES (${a.kind}, ${a.title.slice(0, 200)}, ${(a.body ?? "").slice(0, 1000)}, ${(a.link ?? "").slice(0, 300)}, ${a.dedupeKey ?? null})
      ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`;
    if (!rows.length || !a.email) return;
    const to = await alertRecipients();
    if (!to.length) return;
    const s = await getSettings();
    await enqueueEmail(`alert:${rows[0].id}`, {
      to,
      subject: `[${s.brandName}] ${a.title}`,
      html: layout({
        brand: s.brandName,
        title: a.title,
        body: a.body ? `<p style="white-space:pre-line">${esc(a.body)}</p>` : "",
        cta: a.link ? { label: "Open in dashboard", href: a.link } : undefined,
        footer: "You get this because your email is in Admin → Settings → Team alert emails.",
      }),
      text: `${a.title}\n\n${a.body ?? ""}`,
    });
    kickOutbox();
  } catch (err) {
    console.error("[notify] failed:", err);
  }
}

export async function unreadAlertCount(): Promise<number> {
  try {
    const [r] = await sql()`SELECT count(*)::int AS n FROM admin_notifications WHERE read_at IS NULL`;
    return r.n as number;
  } catch {
    return 0;
  }
}

/** WhatsApp click-to-chat link for an Indian mobile number, with a ready message. */
export function whatsappLink(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "");
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `https://wa.me/91${digits}?text=${encodeURIComponent(message)}`;
}
