import Link from "next/link";
import { feedbackStats, listFeedback } from "@/lib/feedback";

export const metadata = { title: "Feedback" };

export default async function FeedbackAdminPage() {
  const [rows, st] = await Promise.all([listFeedback(), feedbackStats()]);
  const fitTotal = st.fit_small + st.fit_right + st.fit_large;
  const pct = (n: number) => (fitTotal ? Math.round((n / fitTotal) * 100) : 0);
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-serif text-4xl text-wine">Feedback</h1>
        <p className="mt-1 text-sm text-muted">Customers get a feedback request after you mark an order Delivered (by email automatically; by WhatsApp with one tap on the order page). Ratings of 3★ or less are emailed to your team.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-admin"><p className="text-xs uppercase tracking-wider text-muted">Average rating</p><p className="mt-1 font-serif text-4xl text-wine">{st.average ?? "—"}<span className="text-lg text-muted">/5</span></p></div>
        <div className="card-admin"><p className="text-xs uppercase tracking-wider text-muted">Answered</p><p className="mt-1 font-serif text-4xl text-wine">{st.answered}<span className="text-lg text-muted"> of {st.requested}</span></p></div>
        <div className="card-admin"><p className="text-xs uppercase tracking-wider text-muted">Fit</p>
          <p className="mt-2 text-sm">{fitTotal ? <>Just right {pct(st.fit_right)}% · Small {pct(st.fit_small)}% · Big {pct(st.fit_large)}%</> : "No answers yet"}</p></div>
      </div>
      {rows.length === 0 ? <div className="card-admin py-14 text-center text-muted">No feedback yet.</div> : (
        <ul className="card-admin divide-y divide-line !p-0">
          {rows.map((r) => (
            <li key={r.order_id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p><span className="text-plum">{"★".repeat(r.rating)}</span><span className="text-line">{"★".repeat(5 - r.rating)}</span> <span className="ml-2 font-medium">{r.customer_name}</span></p>
                <Link href={`/admin/orders/${r.order_id}`} className="text-sm underline">{r.order_number}</Link>
              </div>
              {r.fit && <p className="mt-1 text-sm text-muted">Fit: {r.fit === "right" ? "just right" : `too ${r.fit}`}</p>}
              {r.comment && <p className="mt-2 whitespace-pre-line text-sm">“{r.comment}”</p>}
              <p className="mt-1 text-xs text-muted">{new Date(r.submitted_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
