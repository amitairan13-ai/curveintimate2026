import Image from "next/image";
import Link from "next/link";
import { discountPercent, formatINR } from "@/lib/money";
import type { ProductCard as Card } from "@/lib/types";
import { FavouriteButton } from "./favourite-button";

export function ProductCard({ p, priority = false }: { p: Card; priority?: boolean }) {
  const off = discountPercent(p.price, p.mrp);
  const soldOut = p.sizes.length > 0 && p.in_stock_sizes.length === 0;
  return (
    <div className="group relative">
    <FavouriteButton variant="card" item={{ productId: p.id, slug: p.slug, name: p.name, image: p.image, price: p.price }} />
    <Link href={`/p/${p.slug}`} className="block">
      <div className="relative aspect-[3/4] overflow-hidden bg-sand">
        {p.image ? (
          <>
            <Image src={p.image} alt={p.image_alt || p.name} fill sizes="(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw" priority={priority}
              className={`object-cover transition-opacity duration-500 ${p.hover_image ? "group-hover:opacity-0" : ""}`} />
            {p.hover_image && (
              <Image src={p.hover_image} alt="" fill sizes="(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw" className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
            )}
          </>
        ) : (
          <div className="flex h-full items-center justify-center font-serif text-xl text-muted">{p.name}</div>
        )}
        <div className="absolute left-2 top-2 flex flex-col gap-1">
          {soldOut ? <span className="bg-ink px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">Sold out</span>
            : p.is_new ? <span className="bg-ivory px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-wine">New</span> : null}
        </div>
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="text-[15px] leading-snug text-ink group-hover:text-plum">{p.name}</h3>
        <p className="flex items-baseline gap-2 text-sm">
          <span className="font-semibold">{formatINR(p.price)}</span>
          {off > 0 && <><s className="text-muted">{formatINR(p.mrp!)}</s><span className="text-plum">{off}% off</span></>}
        </p>
        {p.colors.length > 1 && (
          <div className="flex items-center gap-1.5 pt-0.5" aria-label={`${p.colors.length} colours`}>
            {p.colors.slice(0, 5).map((c) => (
              <span key={c.name} title={c.name} className="size-3 rounded-full border border-line" style={{ background: c.hex ?? "#ccc" }} />
            ))}
            {p.colors.length > 5 && <span className="text-xs text-muted">+{p.colors.length - 5}</span>}
          </div>
        )}
        {p.in_stock_sizes.length > 0 && (
          <p className="text-xs text-muted">{p.in_stock_sizes.length <= 6 ? p.in_stock_sizes.join(" · ") : `${p.in_stock_sizes[0]} – ${p.in_stock_sizes.at(-1)}`}</p>
        )}
      </div>
    </Link>
    </div>
  );
}

export function ProductGrid({ items, priorityCount = 0 }: { items: Card[]; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
      {items.map((p, i) => (<li key={p.id}><ProductCard p={p} priority={i < priorityCount} /></li>))}
    </ul>
  );
}
