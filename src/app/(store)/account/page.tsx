import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordForm, PreferencesForm, ProfileForm } from "@/components/account/forms";
import { getPreferences } from "@/lib/subscribers";
import { getCustomer, listCustomerOrders } from "@/lib/customer-auth";
import { env } from "@/lib/env";
import { formatINR } from "@/lib/money";
import { STATUS_LABEL, type OrderStatus } from "@/lib/types";
import { INDIAN_STATES } from "@/lib/validation";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "My account", robots: { index: false, follow: false } };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function AccountPage() {
  const me = await getCustomer();
  if (!me) redirect("/account/login");
  const orders = await listCustomerOrders(me.id).catch((err) => {
    console.error("[account] orders unavailable:", err);
    return null;
  });
  const prefs = await getPreferences(me.email).catch(() => ({ email: false, phone: false }));
  const first = me.name.split(" ")[0] || "there";

  return (
    <div className="container-page max-w-4xl py-12 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">My account</p>
          <h1 className="mt-3 font-serif text-4xl text-wine sm:text-5xl">Hello, {first}</h1>
          <p className="mt-2 text-sm text-muted">{me.email}</p>
        </div>
        <form action={signOutAction}>
          <button className="btn-ghost">Sign out</button>
        </form>
      </div>

      {me.email === env.adminEmail() && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-plum bg-white p-5">
          <div>
            <p className="font-medium">You&apos;re the store owner</p>
            <p className="text-sm text-muted">This is your shopper account. Products, photos, stock and orders are managed in the owner dashboard.</p>
          </div>
          <a href="/admin/login" className="btn-primary">Open owner dashboard</a>
        </div>
      )}

      <section className="mt-10 bg-white p-6 sm:p-8" aria-labelledby="orders-h">
        <h2 id="orders-h" className="text-sm font-semibold uppercase tracking-widest">My orders</h2>
        {orders === null ? (
          <p className="mt-4 text-sm text-muted">Your orders couldn&apos;t be loaded just now. Please refresh in a moment.</p>
        ) : orders.length === 0 ? (
          <div className="mt-4 text-sm text-muted">
            <p>No orders yet. Orders you place while signed in will appear here.</p>
            <Link href="/shop" className="btn-primary mt-5">Start shopping</Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/order/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 py-4 hover:bg-ivory">
                  <span>
                    <span className="font-medium">{o.order_number}</span>
                    <span className="ml-2 text-sm text-muted">{dateFmt.format(new Date(o.created_at))} · {o.item_count} item{o.item_count === 1 ? "" : "s"}</span>
                  </span>
                  <span className="flex items-center gap-4 text-sm">
                    <span className="rounded-full bg-sand px-3 py-1 text-xs">{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span>
                    <span className="font-medium">{formatINR(o.total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted">Ordered as a guest? Find it on <Link href="/track" className="underline underline-offset-2">Track order</Link>.</p>
      </section>

      <section className="mt-8 bg-white p-6 sm:p-8" aria-labelledby="details-h">
        <h2 id="details-h" className="text-sm font-semibold uppercase tracking-widest">Saved details</h2>
        <p className="mt-1 text-sm text-muted">Filled in for you at checkout.</p>
        <div className="mt-6">
          <ProfileForm
            states={[...INDIAN_STATES]}
            initial={{ name: me.name, phone: me.phone, address1: me.address.address1 ?? "", address2: me.address.address2 ?? "", city: me.address.city ?? "", state: me.address.state ?? "", pincode: me.address.pincode ?? "" }}
          />
        </div>
      </section>

      <section className="mt-8 bg-white p-6 sm:p-8" aria-labelledby="prefs-h">
        <h2 id="prefs-h" className="text-sm font-semibold uppercase tracking-widest">Messages from us</h2>
        <div className="mt-5 max-w-lg">
          <PreferencesForm email={prefs.email} phone={prefs.phone} hasPhone={!!me.phone} />
        </div>
      </section>

      <section className="mt-8 bg-white p-6 sm:p-8" aria-labelledby="pw-h">
        <h2 id="pw-h" className="text-sm font-semibold uppercase tracking-widest">Password</h2>
        <div className="mt-6 max-w-sm">
          <PasswordForm />
        </div>
      </section>
    </div>
  );
}
