import Link from "next/link";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { alertRecipients } from "@/lib/notify";

export const metadata = { title: "Alerts" };

const ICON: Record<string, string> = { order: "🛍️", favourite: "♥", feedback: "★", subscriber: "✉️", system: "⚙️" };
const when = (d: Date) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function AlertsPage({ searchParams }: PageProps<"/admin/alerts">) {
  const sp = await searchParams;
  const kind = typeof sp.kind === "string" && ICON[sp.kind] ? sp.kind : "";
  const db = sql();
  const [rows, recipients] = await Promise.all([
    db<{ id: string; kind: string; title: string; body: string; link: string; read_at: Date | null; created_at: Date }[]>`
      SELECT id, kind, title, body, link, read_at, created_at FROM admin_notifications
      ${kind ? db`WHERE kind = ${kind}` : db``} ORDER BY created_at DESC LIMIT 200`,
    alertRecipients(),
  ]);
  // Seen now: clear the unread badge after this page has been sent.
  after(() => db`UPDATE admin_notifications SET read_at = now() WHERE read_at IS NULL`.then(() => undefined).catch(() => undefined));

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-4xl text-wine">Alerts</h1>
        <p className="mt-1 text-sm text-muted">
          New orders, favourites, feedback and sign-ups.{" "}
          {emailConfigured()
            ? <>Important ones are also emailed to {recipients.length ? recipients.join(", ") : "nobody yet — add Team alert emails in Settings"}.</>
            : <>Email alerts start once email sending is set up (see Settings → Status).</>}
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 text-sm">
        {[["", "All"], ["order", "Orders"], ["favourite", "Favourites"], ["feedback", "Feedback"], ["subscriber", "Subscribers"]].map(([k, l]) => (
          <Link key={k} href={k ? `/admin/alerts?kind=${k}` : "/admin/alerts"} className={`rounded px-3 py-1.5 ${kind === k ? "bg-ink text-white" : "hover:bg-sand"}`}>{l}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <div className="card-admin py-14 text-center text-muted">No alerts yet.</div> : (
        <ul className="card-admin divide-y divide-line !p-0">
          {rows.map((n) => (
            <li key={n.id} className={`flex gap-3 p-4 ${n.read_at ? "" : "bg-rose/10"}`}>
              <span className="mt-0.5 w-6 shrink-0 text-center" aria-hidden>{ICON[n.kind] ?? "•"}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{n.link ? <Link href={n.link} className="hover:text-plum">{n.title}</Link> : n.title}{!n.read_at && <span className="ml-2 text-[10px] font-semibold uppercase text-plum">new</span>}</p>
                {n.body && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{when(n.created_at)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
