import Link from "next/link";
import type { Category } from "@/lib/types";
import { BrandMark } from "@/components/brand";
import { AccountLink, BagLink, FavLink, MobileMenu, Search } from "./header-client";

export function Header({ brandName, announcement, categories, customerName }: { brandName: string; announcement: string; categories: Category[]; customerName: string | null }) {
  const nav = categories.slice(0, 6).map((c) => ({ href: `/c/${c.slug}`, label: c.name }));
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      {announcement && (
        <div className="bg-wine px-4 py-2 text-center text-[12px] tracking-wide text-ivory">{announcement}</div>
      )}
      <header className="sticky top-0 z-40 border-b border-line bg-ivory/95 backdrop-blur supports-[backdrop-filter]:bg-ivory/85">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <MobileMenu nav={nav} brandName={brandName} customerName={customerName} />
          <Link href="/" className="flex items-center gap-2.5 font-serif text-2xl tracking-wide text-wine md:text-[26px]" aria-label={`${brandName} home`}>
            <BrandMark size={44} />
            <span className="hidden whitespace-nowrap sm:inline lg:text-[28px]">{brandName}</span>
          </Link>
          <nav aria-label="Main" className="hidden flex-1 justify-center md:flex">
            <ul className="flex items-center gap-7 text-[13px] font-medium tracking-wide uppercase">
              <li><Link href="/shop" className="py-2 hover:text-plum">Shop all</Link></li>
              {nav.map((n) => (
                <li key={n.href}><Link href={n.href} className="py-2 hover:text-plum">{n.label}</Link></li>
              ))}
              <li><Link href="/size-guide" className="py-2 hover:text-plum">Fit guide</Link></li>
            </ul>
          </nav>
          <div className="flex items-center gap-1">
            <Search />
            <FavLink />
            <AccountLink customerName={customerName} />
            <BagLink />
          </div>
        </div>
      </header>
    </>
  );
}
