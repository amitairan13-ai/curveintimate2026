"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCartCount } from "@/components/cart/cart-store";
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from "@/components/ui/icons";
import { useFavourites } from "@/components/favourites/fav-store";

export function FavLink() {
  const count = useFavourites().length;
  return (
    <Link href="/wishlist" className="relative hidden size-11 items-center justify-center hover:text-plum sm:inline-flex" aria-label={`Favourites, ${count} saved`}>
      <HeartIcon className="size-6" filled={count > 0} />
      {count > 0 && <span className="absolute right-1 top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-plum px-1 text-[10px] font-semibold leading-[18px] text-white">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

export function BagLink() {
  const count = useCartCount();
  return (
    <Link href="/bag" className="relative inline-flex size-11 items-center justify-center hover:text-plum" aria-label={`Bag, ${count} item${count === 1 ? "" : "s"}`}>
      <BagIcon className="size-6" />
      {count > 0 && (
        <span className="absolute right-1 top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-plum px-1 text-[10px] font-semibold leading-[18px] text-white">{count > 99 ? "99+" : count}</span>
      )}
    </Link>
  );
}

/**
 * Overlays render at the end of <body>: the sticky header uses backdrop-blur, which would
 * otherwise trap `position: fixed` children inside the header's 64px box.
 * Only rendered after a click, so `document` always exists here.
 */
const Overlay = ({ children }: { children: React.ReactNode }) => createPortal(children, document.body);

export function Search() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex size-11 items-center justify-center hover:text-plum" aria-label="Search">
        <SearchIcon className="size-6" />
      </button>
      {open && (<Overlay>
        <div className="fixed inset-0 z-50 animate-fade-in bg-ink/30" onClick={() => setOpen(false)}>
          <form
            role="search"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); const t = q.trim(); setOpen(false); router.push(t ? `/shop?q=${encodeURIComponent(t)}` : "/shop"); }}
            className="bg-ivory px-4 py-5 shadow-lg"
          >
            <div className="container-page flex items-center gap-3">
              <SearchIcon className="size-5 text-muted" />
              <label htmlFor="site-search" className="sr-only">Search products</label>
              <input id="site-search" ref={ref} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
                placeholder="Search bras, panties, sleepwear…" className="w-full bg-transparent py-2 text-lg outline-none" maxLength={80} autoComplete="off" enterKeyHint="search" />
              <button type="button" onClick={() => setOpen(false)} className="inline-flex size-11 items-center justify-center" aria-label="Close search"><CloseIcon /></button>
            </div>
          </form>
        </div>
      </Overlay>)}
    </>
  );
}

export function MobileMenu({ nav, brandName, customerName }: { nav: { href: string; label: string }[]; brandName: string; customerName: string | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen(true)} className="-ml-2 inline-flex size-11 items-center justify-center" aria-label="Open menu" aria-expanded={open}>
        <MenuIcon className="size-6" />
      </button>
      {open && (<Overlay>
        <div className="fixed inset-0 z-[60] animate-fade-in bg-ink/40" onClick={() => setOpen(false)}>
          <nav aria-label="Mobile" onClick={(e) => e.stopPropagation()} className="h-full w-[82%] max-w-sm overflow-y-auto bg-ivory p-6 shadow-xl">
            <div className="mb-8 flex items-center justify-between">
              <span className="flex items-center gap-2.5 font-serif text-2xl text-wine"><BrandMark size={40} />{brandName}</span>
              <button type="button" onClick={() => setOpen(false)} className="inline-flex size-11 items-center justify-center" aria-label="Close menu"><CloseIcon /></button>
            </div>
            <Link href="/account" className="mb-6 flex items-center gap-3 rounded-sm bg-white px-4 py-3">
              <UserIcon className="size-6 text-plum" />
              <span>
                <span className="block font-medium">{customerName ? `Hi, ${customerName}` : "Sign in / Sign up"}</span>
                <span className="block text-xs text-muted">{customerName ? "My orders & saved details" : "Track orders, faster checkout"}</span>
              </span>
            </Link>
            <ul className="space-y-1 text-lg">
              <li><Link href="/shop" className="block py-3 border-b border-line">Shop all</Link></li>
              {nav.map((n) => (<li key={n.href}><Link href={n.href} className="block py-3 border-b border-line">{n.label}</Link></li>))}
              <li><Link href="/size-guide" className="block py-3 border-b border-line">Fit &amp; size guide</Link></li>
              <li><Link href="/wishlist" className="block py-3 border-b border-line">My favourites</Link></li>
              <li><Link href="/track" className="block py-3 border-b border-line">Track order</Link></li>
              <li><Link href="/pages/contact" className="block py-3">Help &amp; contact</Link></li>
            </ul>
          </nav>
        </div>
      </Overlay>)}
    </div>
  );
}


export function AccountLink({ customerName }: { customerName: string | null }) {
  return (
    <Link
      href="/account"
      className="inline-flex h-11 items-center justify-center gap-2 px-2 hover:text-plum"
      aria-label={customerName ? `My account (${customerName})` : "Sign in or create an account"}
    >
      <UserIcon className="size-6" />
      <span className="hidden text-[13px] font-medium lg:inline">{customerName ? `Hi, ${customerName}` : "Sign in"}</span>
    </Link>
  );
}
