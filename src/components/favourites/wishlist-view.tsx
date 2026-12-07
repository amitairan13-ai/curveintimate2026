"use client";
/* eslint-disable @next/next/no-img-element -- saved snapshots; product pages use optimised images */

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { favourites, useFavourites, visitorId } from "./fav-store";
import { formatINR } from "@/lib/money";
import { HeartIcon } from "@/components/ui/icons";

const noop = () => () => {};

export function WishlistView() {
  const list = useFavourites();
  const ready = useSyncExternalStore(noop, () => true, () => false); // false only during server render
  if (!ready) return <div className="mt-10 h-40 animate-pulse bg-sand/50" />;
  if (list.length === 0) {
    return (
      <div className="mt-10 bg-white p-10 text-center">
        <HeartIcon className="mx-auto size-10 text-rose" />
        <p className="mt-4 text-muted">Tap the heart on any product to save it here.</p>
        <Link href="/shop" className="btn-primary mt-6">Browse the shop</Link>
      </div>
    );
  }
  return (
    <>
      <p className="mt-3 text-sm text-muted">{list.length} saved · kept on this device</p>
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
        {list.map((f) => (
          <li key={f.productId} className="group relative">
            <button type="button" onClick={() => { favourites.remove(f.productId); void fetch("/api/favourites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: f.productId, visitorId: visitorId(), action: "remove" }) }).catch(() => {}); }}
              aria-label={`Remove ${f.name} from favourites`} className="absolute right-2 top-2 z-10 inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-wine shadow-sm hover:bg-white">
              <HeartIcon className="size-[18px]" filled />
            </button>
            <Link href={`/p/${f.slug}`} className="block">
              <div className="relative aspect-[3/4] overflow-hidden bg-sand">
                {f.image ? <img src={f.image} alt={f.name} loading="lazy" className="size-full object-cover" /> : <div className="flex h-full items-center justify-center font-serif text-xl text-muted">{f.name}</div>}
              </div>
              <h3 className="mt-3 text-[15px] leading-snug group-hover:text-plum">{f.name}</h3>
              <p className="text-sm font-semibold">{formatINR(f.price)}</p>
              <span className="mt-2 inline-block text-xs underline underline-offset-4">Choose size &amp; add to bag</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
