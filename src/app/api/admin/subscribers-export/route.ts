import { getAdmin } from "@/lib/auth";
import { absoluteUrl } from "@/lib/email";
import { listSubscribers } from "@/lib/subscribers";

function csv(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Only people who agreed to that channel, with their personal unsubscribe link. */
export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  if (admin.role !== "owner") return new Response("Only the store owner can download contact lists.", { status: 403 });
  const channel = new URL(req.url).searchParams.get("channel") === "phone" ? "phone" : "email";
  const rows = await listSubscribers({ filter: channel, limit: 100_000 });
  const head = channel === "email" ? ["Email", "Name", "Agreed on", "Source", "Unsubscribe link"] : ["Phone", "Name", "Agreed on", "Source", "Unsubscribe link"];
  const lines = rows.map((r) => [channel === "email" ? r.email : r.phone ? `91${r.phone}` : "", r.name,
    r.consented_at ? new Date(r.consented_at).toISOString().slice(0, 10) : "", r.source, absoluteUrl(`/unsubscribe/${r.unsub_token}`)].map(csv).join(","));
  return new Response("﻿" + [head.join(","), ...lines].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="subscribers-${channel}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
