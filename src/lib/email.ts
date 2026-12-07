import "server-only";
import { after } from "next/server";
import { sql } from "./db";
import { env } from "./env";
import { siteUrl } from "./site-url";

/**
 * Email is sent through an outbox table:
 *  - nothing is lost if the provider is down (retried up to 5 times),
 *  - nothing is sent twice (each email has a dedupe key),
 *  - emails can be scheduled (e.g. feedback a day after delivery),
 *  - pages never wait for, or fail because of, email.
 * Without RESEND_API_KEY emails wait in the outbox (for up to 14 days) until it is set.
 */

export const emailConfigured = () => Boolean(env.resendApiKey());

export type Email = { to: string | string[]; subject: string; html: string; text?: string };

const MAX_ATTEMPTS = 5;

export async function enqueueEmail(dedupeKey: string, email: Email, sendAfter?: Date): Promise<boolean> {
  const to = (Array.isArray(email.to) ? email.to : [email.to]).map((t) => t.trim()).filter(Boolean);
  if (!to.length) return false;
  const rows = await sql()`
    INSERT INTO email_outbox (dedupe_key, to_addr, subject, html, text_body, send_after)
    VALUES (${dedupeKey.slice(0, 200)}, ${to.join(",")}, ${email.subject.slice(0, 300)}, ${email.html}, ${email.text ?? ""}, ${sendAfter ?? new Date()})
    ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`;
  return rows.length > 0;
}

/** Sends one email through Resend. Throws with a readable reason on failure. */
async function deliver(to: string[], subject: string, html: string, text: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendApiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.emailFrom() || "Curve Intimate <onboarding@resend.dev>", to, subject, html, text: text || undefined }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
}

/** Sends due emails. Safe to run from several places at once (rows are claimed). Never throws. */
export async function processOutbox(limit = 25): Promise<{ sent: number; failed: number; waiting: boolean }> {
  const out = { sent: 0, failed: 0, waiting: false };
  try {
    const db = sql();
    await db`UPDATE email_outbox SET status = 'skipped', last_error = 'Not sent within 14 days'
      WHERE status = 'pending' AND created_at < now() - interval '14 days'`;
    if (!emailConfigured()) { out.waiting = true; return out; }
    // Claim: bump attempts and push send_after out, so a parallel run (or a crash) can't double-send.
    const due = await db<{ id: string; to_addr: string; subject: string; html: string; text_body: string; attempts: number }[]>`
      UPDATE email_outbox SET attempts = attempts + 1, send_after = now() + make_interval(mins => 10 * (attempts + 1))
      WHERE id IN (SELECT id FROM email_outbox WHERE status = 'pending' AND send_after <= now() ORDER BY send_after LIMIT ${limit} FOR UPDATE SKIP LOCKED)
      RETURNING id, to_addr, subject, html, text_body, attempts`;
    for (const m of due) {
      try {
        await deliver(m.to_addr.split(","), m.subject, m.html, m.text_body);
        await db`UPDATE email_outbox SET status = 'sent', sent_at = now(), last_error = '' WHERE id = ${m.id}`;
        out.sent++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await db`UPDATE email_outbox SET last_error = ${msg.slice(0, 500)}, status = ${m.attempts >= MAX_ATTEMPTS ? "failed" : "pending"} WHERE id = ${m.id}`;
        out.failed++;
        console.error("[email] send failed:", msg);
      }
    }
  } catch (err) {
    console.error("[email] outbox run failed:", err);
  }
  return out;
}

/** Sends waiting emails after the response has gone out. Use right after enqueueing. */
export function kickOutbox() {
  try {
    after(() => processOutbox(10));
  } catch {
    // Outside a request (tests, scripts): the daily job or next request will send it.
  }
}

/* ---------------- Templates ---------------- */

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export const absoluteUrl = (path: string) => (path.startsWith("http") ? path : `${siteUrl()}${path.startsWith("/") ? "" : "/"}${path}`);

/** Brand email layout. `body` is trusted HTML built with esc(); `footer` adds e.g. an unsubscribe line. */
export function layout(opts: { title: string; body: string; cta?: { label: string; href: string }; footer?: string; brand?: string }) {
  const brand = esc(opts.brand ?? "Curve Intimate");
  const cta = opts.cta
    ? `<p style="margin:28px 0"><a href="${esc(absoluteUrl(opts.cta.href))}" style="background:#5a1f2b;color:#fff;text-decoration:none;padding:13px 26px;border-radius:2px;font-weight:600;display:inline-block">${esc(opts.cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f7f2ec;font-family:Arial,Helvetica,sans-serif;color:#292525">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff">
<tr><td style="background:#35171d;padding:22px 28px"><img src="${esc(absoluteUrl("/brand/mark-88.png"))}" alt="" height="36" style="vertical-align:middle;margin-right:10px"><span style="color:#f1d9a8;font-family:Georgia,serif;font-size:22px;vertical-align:middle">${brand}</span></td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6"><h1 style="font-family:Georgia,serif;font-weight:normal;color:#35171d;font-size:26px;margin:0 0 16px">${esc(opts.title)}</h1>${opts.body}${cta}</td></tr>
<tr><td style="padding:18px 28px;background:#f7f2ec;font-size:12px;color:#6b6160">${opts.footer ?? ""}</td></tr>
</table></td></tr></table></body></html>`;
}
