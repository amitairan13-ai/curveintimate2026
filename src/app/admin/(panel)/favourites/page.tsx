import Link from "next/link";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { listFavouriteLeads, markLeadHandled, topFavouritedProducts } from "@/lib/favourites";
import { whatsappLink } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { siteUrl } from "@/lib/site-url";

export const metadata = { title: "Favourites" };

async function handledAction(fd: FormData) {
  "use server";
  await requireAdmin();
  const v = String(fd.get("visitor") ?? "");
  if (/^[A-Za-z0-9_-]{8,64}$/.test(v)) await markLeadHandled(v);
  revalidatePath("/admin/favourites");
}

const when = (d: Date) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function FavouritesPage({ searchParams }: PageProps<"/admin/favourites">) {
  const sp = await searchParams;
  const all = sp.show === "all";
  const [leads, top, s] = await Promise.all([listFavouriteLeads({ identifiedOnly: !all }), topFavouritedProducts(8), getSettings()]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-4xl text-wine">Favourites</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Shoppers who saved products. People who left contact details (or were signed in) are leads — a quick, friendly message often turns them into orders. New leads also appear in Alerts and are emailed to your team.</p>
      </div>

      {top.length > 0 && (
        <section className="card-admin">
          <h2 className="font-semibold">Most saved products</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {top.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/admin/products/${p.id}`} className="hover:text-plum">{p.name}</Link>
                <span className="text-muted">{p.saves} saves · {p.saves_7d} this week</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{all ? "Everyone who saved" : "Leads with contact details"}</h2>
          <Link href={all ? "/admin/favourites" : "/admin/favourites?show=all"} className="text-sm underline">{all ? "Show leads only" : "Include anonymous visitors"}</Link>
        </div>
        {leads.length === 0 ? <div className="card-admin py-12 text-center text-muted">Nothing yet. When shoppers tap ♥ on a product, they show up here.</div> : (
          <ul className="space-y-3">
            {leads.map((l) => {
              const product = l.products[0];
              const msg = `Hi ${l.name.split(" ")[0] || ""}, this is ${s.brandName} 👋 We saw you liked “${product?.name}”. Can we help with size or colour? ${siteUrl()}/p/${product?.slug}`;
              const wa = l.phone ? whatsappLink(l.phone, msg) : null;
              return (
                <li key={l.visitor_id} className={`card-admin ${l.handled ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{l.name || (l.phone || l.email ? "Customer" : "Anonymous visitor")} {l.customer_id && <span className="ml-1 rounded bg-sand px-1.5 py-0.5 text-[10px] uppercase">account</span>}</p>
                      <p className="text-sm text-muted">{[l.phone, l.email].filter(Boolean).join(" · ") || "No contact details"}</p>
                      <p className="mt-2 text-sm">Saved: {l.products.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link href={`/p/${p.slug}`} target="_blank" className="underline-offset-2 hover:underline">{p.name}</Link></span>)}</p>
                      <p className="mt-1 text-xs text-muted">Last saved {when(l.last_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary !min-h-9 !py-1 text-xs">WhatsApp</a>}
                      {l.email && <a href={`mailto:${l.email}?subject=${encodeURIComponent(`About ${product?.name ?? "your favourites"}`)}`} className="btn-secondary !min-h-9 !py-1 text-xs">Email</a>}
                      {l.phone && <a href={`tel:+91${l.phone}`} className="btn-secondary !min-h-9 !py-1 text-xs">Call</a>}
                      {!l.handled && (l.phone || l.email) && (
                        <form action={handledAction}><input type="hidden" name="visitor" value={l.visitor_id} /><button className="btn-ghost !min-h-9 !py-1 text-xs">Mark done</button></form>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
