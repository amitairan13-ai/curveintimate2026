import { PasswordForm } from "@/components/admin/password-form";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const admin = await requireAdmin();
  const log = await sql()`SELECT actor, action, entity, entity_id, created_at FROM audit_log ORDER BY created_at DESC LIMIT 30`;
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-4xl text-wine">Account</h1>
      <p className="text-sm text-muted">Signed in as {admin.email}</p>
      <PasswordForm />
      <section className="card-admin">
        <h2 className="font-semibold">Recent activity</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {log.map((l, i) => <li key={i} className="flex justify-between gap-4 py-2"><span>{l.action} <span className="text-muted">{l.entity_id ?? ""}</span></span><span className="shrink-0 text-xs text-muted">{new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span></li>)}
          {log.length === 0 && <li className="py-2 text-muted">No activity yet.</li>}
        </ul>
      </section>
    </div>
  );
}
