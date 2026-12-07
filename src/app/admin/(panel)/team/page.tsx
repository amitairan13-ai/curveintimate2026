import { requireOwner } from "@/lib/auth";
import { listTeam } from "@/lib/team";
import { AddStaffForm, RemoveStaffButton } from "@/components/admin/team-forms";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requireOwner();
  const team = await listTeam();
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-4xl text-wine">Team</h1>
        <p className="mt-1 text-sm text-muted">Give each person their own login, so you can see who did what (Account → Recent activity) and remove access any time.
          Staff can manage products, orders, customers, favourites and feedback. Only the owner can change settings, the team, or download contact lists.</p>
      </div>
      <ul className="card-admin divide-y divide-line !p-0">
        {team.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-medium">{m.name} {m.id === me.id && <span className="text-muted">(you)</span>}</p>
              <p className="text-muted">{m.email} · <span className={m.role === "owner" ? "text-plum" : ""}>{m.role === "owner" ? "Owner" : "Staff"}</span> · added {new Date(m.created_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</p>
            </div>
            {m.role === "staff" && m.id !== me.id && <RemoveStaffButton id={m.id} email={m.email} />}
          </li>
        ))}
      </ul>
      <AddStaffForm />
      <p className="text-xs text-muted">Alert emails go to the addresses in Settings → Team alerts, which don&apos;t need a login.</p>
    </div>
  );
}
