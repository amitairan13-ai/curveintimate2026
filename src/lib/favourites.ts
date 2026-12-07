import "server-only";
import { sql } from "./db";
import { notifyAdmin } from "./notify";
import { getSettings } from "./settings";

export const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/;

type Contact = { name: string; email: string; phone: string; customerId: string | null };

/** Contact details already known for this visitor (signed in, or given with an earlier favourite). */
async function knownContact(visitorId: string, customer: { id: string; name: string; email: string; phone: string } | null): Promise<Contact | null> {
  if (customer) return { name: customer.name, email: customer.email, phone: customer.phone, customerId: customer.id };
  const [r] = await sql()<{ name: string; email: string; phone: string }[]>`
    SELECT name, email, phone FROM favourites WHERE visitor_id = ${visitorId} AND (email <> '' OR phone <> '')
    ORDER BY created_at DESC LIMIT 1`;
  return r ? { ...r, customerId: null } : null;
}

const who = (c: Contact) => [c.name || "A customer", c.phone, c.email].filter(Boolean).join(" · ");

/**
 * Records a favourite. Alerts the team: right away (with email) when we know who it is, otherwise
 * one dashboard alert per product per day so anonymous browsing doesn't flood anyone.
 * Returns whether we'd like the shopper's contact details.
 */
export async function addFavourite(productId: string, visitorId: string, customer: { id: string; name: string; email: string; phone: string } | null)
  : Promise<{ ok: boolean; needContact: boolean }> {
  const db = sql();
  const [p] = await db<{ id: string; name: string; slug: string }[]>`SELECT id, name, slug FROM products WHERE id = ${productId} AND status = 'published'`;
  if (!p) return { ok: false, needContact: false };
  const contact = await knownContact(visitorId, customer);
  const [row] = await db<{ id: string }[]>`
    INSERT INTO favourites (product_id, visitor_id, customer_id, name, email, phone)
    VALUES (${p.id}, ${visitorId}, ${contact?.customerId ?? null}, ${contact?.name ?? ""}, ${contact?.email ?? ""}, ${contact?.phone ?? ""})
    ON CONFLICT (product_id, visitor_id) DO NOTHING RETURNING id`;
  if (row && (await getSettings()).notifyFavourites) {
    if (contact) {
      await notifyAdmin({
        kind: "favourite", title: `${contact.name || "A customer"} saved “${p.name}”`,
        body: `${who(contact)}\nThey may be ready to buy — a friendly message or offer could help.`,
        link: "/admin/favourites", dedupeKey: `fav:${row.id}`, email: true,
      });
    } else {
      const today = new Date().toISOString().slice(0, 10);
      await notifyAdmin({ kind: "favourite", title: `Shoppers are saving “${p.name}”`, body: "Saved by a visitor who hasn't shared contact details yet.", link: "/admin/favourites", dedupeKey: `fav-anon:${p.id}:${today}` });
    }
  }
  return { ok: true, needContact: !contact };
}

export async function removeFavourite(productId: string, visitorId: string) {
  await sql()`DELETE FROM favourites WHERE product_id = ${productId} AND visitor_id = ${visitorId}`;
}

/** Attaches a guest's contact details to all their favourites and alerts the team once. */
export async function attachContact(visitorId: string, c: { name: string; email: string; phone: string }): Promise<number> {
  const db = sql();
  const rows = await db<{ name: string }[]>`
    UPDATE favourites f SET name = ${c.name}, email = ${c.email}, phone = ${c.phone}
    FROM products p WHERE p.id = f.product_id AND f.visitor_id = ${visitorId}
    RETURNING p.name`;
  if (rows.length) {
    await notifyAdmin({
      kind: "favourite",
      title: `New lead: ${c.name || c.phone || c.email} saved ${rows.length === 1 ? `“${rows[0].name}”` : `${rows.length} products`}`,
      body: `${[c.name, c.phone, c.email].filter(Boolean).join(" · ")}\nSaved: ${rows.map((r) => r.name).join(", ")}`,
      link: "/admin/favourites", dedupeKey: `fav-lead:${visitorId}:${c.phone || c.email}`, email: true,
    });
  }
  return rows.length;
}

export type FavouriteLead = {
  visitor_id: string; name: string; email: string; phone: string; customer_id: string | null;
  products: { id: string; name: string; slug: string }[]; last_at: Date; handled: boolean;
};

/** People who saved products, newest first, grouped per person. */
export async function listFavouriteLeads(opts: { identifiedOnly?: boolean; limit?: number } = {}): Promise<FavouriteLead[]> {
  const db = sql();
  return db<FavouriteLead[]>`
    SELECT f.visitor_id, max(f.name) AS name, max(f.email) AS email, max(f.phone) AS phone, max(f.customer_id::text)::uuid AS customer_id,
      json_agg(json_build_object('id', p.id, 'name', p.name, 'slug', p.slug) ORDER BY f.created_at DESC) AS products,
      max(f.created_at) AS last_at, bool_and(f.handled_at IS NOT NULL) AS handled
    FROM favourites f JOIN products p ON p.id = f.product_id
    GROUP BY f.visitor_id
    ${opts.identifiedOnly ? db`HAVING max(f.email) <> '' OR max(f.phone) <> ''` : db``}
    ORDER BY max(f.created_at) DESC LIMIT ${opts.limit ?? 300}`;
}

export async function topFavouritedProducts(limit = 10) {
  return sql()<{ id: string; name: string; slug: string; saves: number; saves_7d: number }[]>`
    SELECT p.id, p.name, p.slug, count(*)::int AS saves, count(*) FILTER (WHERE f.created_at > now() - interval '7 days')::int AS saves_7d
    FROM favourites f JOIN products p ON p.id = f.product_id
    GROUP BY p.id ORDER BY saves DESC LIMIT ${limit}`;
}

export async function markLeadHandled(visitorId: string) {
  await sql()`UPDATE favourites SET handled_at = now() WHERE visitor_id = ${visitorId} AND handled_at IS NULL`;
}
