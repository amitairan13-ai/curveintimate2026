import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import type { SiteSettings } from "@/lib/settings";
import { NewsletterForm } from "./newsletter-form";

export function Footer({ s }: { s: SiteSettings }) {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 bg-wine text-ivory/90">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link href="/" className="inline-block" aria-label={`${s.brandName} home`}><BrandLogo height={132} alt={s.brandName} /></Link>
          <p className="mt-5 max-w-xs text-sm leading-6 text-ivory/75">{s.tagline}</p>
          <div className="mt-6 max-w-xs">
            <p className="eyebrow !text-rose">Offers &amp; new arrivals</p>
            <NewsletterForm />
          </div>
        </div>
        <div>
          <p className="eyebrow !text-rose">Shop</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/shop" className="hover:text-white">All products</Link></li>
            <li><Link href="/shop?sort=newest" className="hover:text-white">New arrivals</Link></li>
            <li><Link href="/size-guide" className="hover:text-white">Fit &amp; size guide</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-rose">Help</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/track" className="hover:text-white">Track your order</Link></li>
            <li><Link href="/wishlist" className="hover:text-white">My favourites</Link></li>
            <li><Link href="/pages/shipping" className="hover:text-white">Shipping</Link></li>
            <li><Link href="/pages/returns" className="hover:text-white">Returns &amp; exchanges</Link></li>
            <li><Link href="/pages/contact" className="hover:text-white">Contact us</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-rose">Contact</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {s.contactEmail && <li><a href={`mailto:${s.contactEmail}`} className="hover:text-white">{s.contactEmail}</a></li>}
            {s.contactPhone && <li><a href={`tel:${s.contactPhone.replace(/\s/g, "")}`} className="hover:text-white">{s.contactPhone}</a></li>}
            {s.whatsapp && <li><a href={`https://wa.me/${s.whatsapp.replace(/\D/g, "")}`} className="hover:text-white" rel="noopener noreferrer" target="_blank">WhatsApp us</a></li>}
            {s.instagram && <li><a href={s.instagram} className="hover:text-white" rel="noopener noreferrer" target="_blank">Instagram</a></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-ivory/15">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-ivory/60 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p>© {year} {s.legalName || s.brandName}. All rights reserved.</p>
            {(s.gstin || s.businessAddress) && <p>{[s.businessAddress, s.gstin && `GSTIN ${s.gstin}`].filter(Boolean).join(" · ")}</p>}
            {s.grievanceName && (
              <p>Grievance Officer: {s.grievanceName}
                {s.grievanceEmail && <> · <a href={`mailto:${s.grievanceEmail}`} className="underline hover:text-white">{s.grievanceEmail}</a></>}
                {s.grievancePhone && <> · <a href={`tel:${s.grievancePhone.replace(/\s/g, "")}`} className="hover:text-white">{s.grievancePhone}</a></>}
              </p>
            )}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li><Link href="/pages/privacy" className="hover:text-white">Privacy</Link></li>
            <li><Link href="/pages/terms" className="hover:text-white">Terms</Link></li>
            <li><Link href="/pages/about" className="hover:text-white">Our story</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
