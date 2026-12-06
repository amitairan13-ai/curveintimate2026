import Image from "next/image";
import Link from "next/link";
import { ProductGrid } from "@/components/store/product-card";
import { LeafIcon, RulerIcon, SwapIcon, TruckIcon } from "@/components/ui/icons";
import { listCategories, listProducts } from "@/lib/catalog";
import { formatINR } from "@/lib/money";
import { getSettings } from "@/lib/settings";

export default async function HomePage() {
  const s = await getSettings();
  const [categories, featured, latest] = await Promise.all([
    listCategories({ activeOnly: true }),
    listProducts({ featuredOnly: true, limit: 8 }),
    listProducts({ sort: "newest", limit: 8 }),
  ]);
  const bestsellers = featured.items.length ? featured.items : latest.items.slice(0, 8);
  const isEmpty = latest.total === 0;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-sand">
        <div className="container-page grid items-center gap-8 py-12 md:grid-cols-2 md:py-20 lg:py-24">
          <div className="relative z-10 max-w-xl">
            {s.heroEyebrow && <p className="eyebrow">{s.heroEyebrow}</p>}
            <h1 className="mt-4 font-serif text-[40px] leading-[1.05] text-wine sm:text-5xl lg:text-6xl">{s.heroTitle}</h1>
            {s.heroSubtitle && <p className="mt-5 max-w-md text-[15px] leading-7 text-ink/80">{s.heroSubtitle}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={s.heroCtaHref || "/shop"} className="btn-primary">{s.heroCtaLabel || "Shop now"}</Link>
              <Link href="/size-guide" className="btn-secondary">Find my size</Link>
            </div>
          </div>
          <div className="relative aspect-[4/5] w-full md:aspect-[4/5]">
            {s.heroImage ? (
              <Image src={s.heroImage} alt="" fill priority sizes="(min-width:768px) 50vw, 100vw" className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center bg-gradient-to-br from-rose/40 via-sand to-ivory">
                <span className="font-serif text-7xl text-wine/30">{s.brandName.slice(0, 1)}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Promise strip */}
      <section aria-label="Why shop with us" className="border-b border-line">
        <ul className="container-page grid grid-cols-2 gap-6 py-8 text-sm md:grid-cols-4">
          <li className="flex items-start gap-3"><TruckIcon className="mt-0.5 size-5 shrink-0 text-plum" /><span>{s.freeShippingThreshold > 0 ? <>Free shipping over {formatINR(s.freeShippingThreshold)}</> : <>Dispatch in {s.dispatchDays}</>}</span></li>
          <li className="flex items-start gap-3"><SwapIcon className="mt-0.5 size-5 shrink-0 text-plum" /><span>Easy size exchanges</span></li>
          <li className="flex items-start gap-3"><RulerIcon className="mt-0.5 size-5 shrink-0 text-plum" /><span>Fit guide on every product</span></li>
          <li className="flex items-start gap-3"><LeafIcon className="mt-0.5 size-5 shrink-0 text-plum" /><span>{s.codEnabled ? "Cash on delivery available" : "Secure online payment"}</span></li>
        </ul>
      </section>

      {/* Categories */}
      {categories.length > 0 && (
        <section className="container-page pt-16" aria-labelledby="cat-h">
          <h2 id="cat-h" className="font-serif text-3xl text-wine sm:text-4xl">Shop by category</h2>
          <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden bg-sand">
                  {c.image_url ? (
                    <Image src={c.image_url} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-b from-sand to-rose/40" />
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-wine/80 to-transparent p-4 pt-12">
                    <span className="font-serif text-2xl text-white">{c.name}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isEmpty ? (
        <section className="container-page py-24 text-center">
          <p className="eyebrow">Coming soon</p>
          <h2 className="mt-3 font-serif text-4xl text-wine">Our first collection is almost here</h2>
          <p className="mx-auto mt-4 max-w-md text-muted">We&apos;re putting the finishing touches on every piece. Check back very soon.</p>
        </section>
      ) : (
        <>
          <section className="container-page pt-20" aria-labelledby="best-h">
            <div className="flex items-end justify-between gap-4">
              <h2 id="best-h" className="font-serif text-3xl text-wine sm:text-4xl">{featured.items.length ? "Bestsellers" : "Just in"}</h2>
              <Link href="/shop" className="text-sm font-medium underline underline-offset-4 hover:text-plum">View all</Link>
            </div>
            <div className="mt-8"><ProductGrid items={bestsellers} /></div>
          </section>
          {featured.items.length > 0 && latest.items.length > 0 && (
            <section className="container-page pt-20" aria-labelledby="new-h">
              <div className="flex items-end justify-between gap-4">
                <h2 id="new-h" className="font-serif text-3xl text-wine sm:text-4xl">New arrivals</h2>
                <Link href="/shop?sort=newest" className="text-sm font-medium underline underline-offset-4 hover:text-plum">View all</Link>
              </div>
              <div className="mt-8"><ProductGrid items={latest.items.slice(0, 4)} /></div>
            </section>
          )}
        </>
      )}

      {/* Fit confidence */}
      <section className="mt-24 bg-sand">
        <div className="container-page grid gap-10 py-16 md:grid-cols-2 md:items-center">
          <div>
            <p className="eyebrow">Fit confidence</p>
            <h2 className="mt-3 font-serif text-4xl text-wine">Not sure of your size?</h2>
            <p className="mt-4 max-w-md leading-7 text-ink/80">Measure in two minutes with a soft tape. Our size charts are specific to each product family, and if it&apos;s not quite right, exchange for another size.</p>
            <Link href="/size-guide" className="btn-primary mt-8">Open the fit guide</Link>
          </div>
          <ol className="grid gap-4 text-sm">
            {["Measure under your bust, snug and level — that's your band.", "Measure around the fullest part of your bust — the difference gives your cup.", "Compare with the chart for that product, then pick your size with confidence."].map((t, i) => (
              <li key={i} className="flex gap-4 bg-ivory p-5"><span className="font-serif text-3xl leading-none text-plum">{i + 1}</span><span className="leading-6">{t}</span></li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
