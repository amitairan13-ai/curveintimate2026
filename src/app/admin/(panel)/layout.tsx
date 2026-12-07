import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { maybeRunMaintenance } from "@/lib/maintenance";
import { unreadAlertCount } from "@/lib/notify";
import { BrandMark } from "@/components/brand";
import { AdminNav } from "@/components/admin/nav";
import { Toaster } from "@/components/ui/toast";
import { logoutAction } from "./actions";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const unread = await unreadAlertCount();
  maybeRunMaintenance(); // sends scheduled emails even without the daily job
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[230px_1fr]">
      <aside className="border-b border-line bg-wine text-ivory lg:border-b-0">
        <div className="flex items-center justify-between px-5 py-4 lg:block lg:py-6">
          <Link href="/admin" className="flex items-center gap-2.5 font-serif text-2xl"><BrandMark size={36} on="dark" />Curve Intimate</Link>
          <p className="hidden text-xs text-ivory/60 lg:mt-1 lg:block">{admin.email}</p>
        </div>
        <AdminNav unread={unread} owner={admin.role === "owner"} />
        <div className="hidden space-y-1 px-3 pb-6 lg:block">
          <a href="/" target="_blank" rel="noopener" className="block rounded px-3 py-2 text-sm text-ivory/80 hover:bg-white/10">View live store ↗</a>
          <form action={logoutAction}><button className="w-full rounded px-3 py-2 text-left text-sm text-ivory/80 hover:bg-white/10">Log out</button></form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      <Toaster />
    </div>
  );
}
