import "server-only";
import { sql } from "./db";
import { notifyAdmin } from "./notify";

const TOKEN_RE = /^[0-9a-f]{36}$/;

export type FeedbackView = {
  order_id: string; order_number: string; customer_name: string; items: string[];
  rating: number | null; fit: string | null; comment: string; submitted_at: Date | null;
};

export async function getFeedbackByToken(token: string): Promise<FeedbackView | null> {
  if (!TOKEN_RE.test(token)) return null;
  const [r] = await sql()<FeedbackView[]>`
    SELECT f.order_id, o.order_number, o.customer_name, f.rating, f.fit, f.comment, f.submitted_at,
      coalesce((SELECT array_agg(oi.name || ' (' || oi.size || ')' ORDER BY oi.name) FROM order_items oi WHERE oi.order_id = o.id), '{}') AS items
    FROM order_feedback f JOIN orders o ON o.id = f.order_id WHERE f.token = ${token}`;
  return r ?? null;
}

/** Saves the answer once. Low ratings alert the team by email so someone can make it right. */
export async function submitFeedback(token: string, a: { rating: number; fit: "small" | "right" | "large" | null; comment: string }): Promise<boolean> {
  if (!TOKEN_RE.test(token) || !Number.isInteger(a.rating) || a.rating < 1 || a.rating > 5) return false;
  const [r] = await sql()<{ order_id: string; order_number: string; customer_name: string; customer_phone: string }[]>`
    UPDATE order_feedback f SET rating = ${a.rating}, fit = ${a.fit}, comment = ${a.comment.slice(0, 2000)}, submitted_at = now()
    FROM orders o WHERE o.id = f.order_id AND f.token = ${token} AND f.submitted_at IS NULL
    RETURNING f.order_id, o.order_number, o.customer_name, o.customer_phone`;
  if (!r) return false;
  const low = a.rating <= 3;
  await notifyAdmin({
    kind: "feedback",
    title: `${"★".repeat(a.rating)}${"☆".repeat(5 - a.rating)} from ${r.customer_name} (${r.order_number})`,
    body: [a.fit && `Fit: ${a.fit === "right" ? "just right" : `too ${a.fit}`}`, a.comment && `“${a.comment.slice(0, 400)}”`, low && `Please reach out: ${r.customer_phone}`].filter(Boolean).join("\n"),
    link: `/admin/orders/${r.order_id}`,
    dedupeKey: `feedback:${r.order_id}`,
    email: low,
  });
  return true;
}

export async function listFeedback(limit = 200) {
  return sql()<{ order_id: string; order_number: string; customer_name: string; rating: number; fit: string | null; comment: string; submitted_at: Date }[]>`
    SELECT f.order_id, o.order_number, o.customer_name, f.rating, f.fit, f.comment, f.submitted_at
    FROM order_feedback f JOIN orders o ON o.id = f.order_id
    WHERE f.submitted_at IS NOT NULL ORDER BY f.submitted_at DESC LIMIT ${limit}`;
}

export async function feedbackStats() {
  const [r] = await sql()`
    SELECT count(*)::int AS requested, count(submitted_at)::int AS answered, round(avg(rating)::numeric, 1)::float AS average,
      count(*) FILTER (WHERE fit = 'small')::int AS fit_small, count(*) FILTER (WHERE fit = 'right')::int AS fit_right, count(*) FILTER (WHERE fit = 'large')::int AS fit_large
    FROM order_feedback`;
  return r as { requested: number; answered: number; average: number | null; fit_small: number; fit_right: number; fit_large: number };
}

export async function feedbackForOrder(orderId: string) {
  const [r] = await sql()<{ token: string; rating: number | null; fit: string | null; comment: string; submitted_at: Date | null; emailed_at: Date | null; whatsapp_at: Date | null }[]>`
    SELECT token, rating, fit, comment, submitted_at, emailed_at, whatsapp_at FROM order_feedback WHERE order_id = ${orderId}`;
  return r ?? null;
}
