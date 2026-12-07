import Link from "next/link";
import { listSubscribers, subscriberCounts } from "@/lib/subscribers";
import { whatsappLink } from "@/lib/notify";

export const metadata = { title: "Subscribers" };

const FILTERS = [["all", "Opted in"], ["email", "Email"], ["phone", "SMS / WhatsApp"], ["unsubscribed", "Unsubscribed"]] as const;
const date = (d: Date | null) => (d ? new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }) : "—");

export default async function SubscribersPage({ searchParams }: PageProps<"/admin/subscribers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const filter = (FILTERS.find(([k]) => k === sp.f)?.[0] ?? "all") as (typeof FILTERS)[number][0];
  const [rows, counts] = await Promise.all([listSubscribers({ q, filter }), subscriberCounts()]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-wine">Subscribers</h1>
          <p className="mt-1 text-sm text-muted">People who agreed to offers &amp; updates — {counts.email} by email, {counts.phone} by SMS/WhatsApp.</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/admin/subscribers-export?channel=email" className="btn-secondary" download>Export emails</a>
          <a href="/api/admin/subscribers-export?channel=phone" className="btn-secondary" download>Export phones</a>
        </div>
      </div>
      <p className="max-w-3xl rounded bg-sand/60 p-4 text-sm leading-6">
        Only message people in these lists, and only on the channel they agreed to. Every promotional email must include their
        unsubscribe link (in the export). For WhatsApp campaigns use approved templates (WhatsApp Business / a provider like Interakt, AiSensy or Wati) — they handle opt-outs.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1 text-sm">
          {FILTERS.map(([k, l]) => <Link key={k} href={k === "all" ? "/admin/subscribers" : `/admin/subscribers?f=${k}`} className={`rounded px-3 py-1.5 ${filter === k ? "bg-ink text-white" : "hover:bg-sand"}`}>{l}</Link>)}
        </nav>
        <form className="flex gap-2">
          {filter !== "all" && <input type="hidden" name="f" value={filter} />}
          <input name="q" defaultValue={q} placeholder="Email, phone or name" className="input !min-h-10 !py-1.5" aria-label="Search subscribers" />
          <button className="btn-secondary !min-h-10 !py-1.5">Search</button>
        </form>
      </div>
      {rows.length === 0 ? <div className="card-admin py-14 text-center text-muted">No one here yet. People join from the footer form, sign-up and checkout.</div> : (
        <div className="card-admin overflow-x-auto !p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-4">Person</th><th className="p-4">Email</th><th className="p-4">SMS / WhatsApp</th><th className="p-4">Joined from</th><th className="p-4">Consent</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const wa = r.phone && r.phone_opt_in ? whatsappLink(r.phone, `Hi ${r.name.split(" ")[0] || ""} 👋`) : null;
                return (
                  <tr key={r.id} className="hover:bg-ivory/60">
                    <td className="p-4">{r.name || <span className="text-muted">—</span>}</td>
                    <td className="p-4">{r.email ? <span className={r.email_opt_in ? "" : "text-muted line-through"}>{r.email}</span> : <span className="text-muted">—</span>}</td>
                    <td className="p-4">{r.phone ? <span className={r.phone_opt_in ? "" : "text-muted line-through"}>{r.phone}</span> : <span className="text-muted">—</span>}
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs text-success underline">WhatsApp</a>}</td>
                    <td className="p-4 capitalize">{r.source}</td>
                    <td className="p-4 text-xs">{r.unsubscribed_at && !r.email_opt_in && !r.phone_opt_in ? <>Unsubscribed {date(r.unsubscribed_at)}</> : <>Agreed {date(r.consented_at)}</>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
