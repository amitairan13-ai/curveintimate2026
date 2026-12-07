import type { Metadata } from "next";
import Link from "next/link";
import { SizeGuideTable } from "@/components/store/size-guide-table";
import { listCategories } from "@/lib/catalog";
import { getStoreSizeGuide } from "@/lib/settings";

export const metadata: Metadata = { title: "Fit & size guide", description: "How to measure yourself and find your size, with product-specific size charts." };

export default async function SizeGuidePage() {
  const [allCats, storeGuide] = await Promise.all([listCategories({ activeOnly: true }), getStoreSizeGuide()]);
  const cats = allCats.filter((c) => c.size_guide);
  return (
    <div className="container-page max-w-4xl py-12 sm:py-16">
      <p className="eyebrow">Fit confidence</p>
      <h1 className="mt-2 font-serif text-5xl text-wine">Fit &amp; size guide</h1>
      <p className="mt-4 max-w-2xl leading-7 text-ink/80">Use a soft measuring tape and wear a non-padded bra. Keep the tape level and snug, not tight. Sizes vary by product family, so check the chart for the type of piece you&apos;re buying.</p>
      <ol className="mt-10 grid gap-4 sm:grid-cols-3">
        {[["Underbust", "Wrap the tape snugly around your ribcage, directly under your bust. This gives your band size."], ["Bust", "Measure loosely around the fullest part of your bust. The difference from underbust gives your cup."], ["Hips", "Stand with feet together and measure around the fullest part of your hips for briefs and shapewear."]].map(([t, d], i) => (
          <li key={t} className="bg-white p-5"><span className="font-serif text-3xl text-plum">{i + 1}</span><h2 className="mt-2 font-semibold">{t}</h2><p className="mt-1 text-sm leading-6 text-muted">{d}</p></li>
        ))}
      </ol>
      <div className="mt-14 space-y-12">
        {storeGuide && (
          <section aria-labelledby="sg-store">
            <h2 id="sg-store" className="mb-4 font-serif text-3xl text-wine">Size chart</h2>
            <SizeGuideTable guide={storeGuide} />
          </section>
        )}
        {!storeGuide && cats.length === 0 ? <p className="text-muted">Product size charts will appear here soon.</p> : cats.map((c) => (
          <section key={c.id} aria-labelledby={`sg-${c.slug}`}>
            <div className="mb-4 flex items-end justify-between"><h2 id={`sg-${c.slug}`} className="font-serif text-3xl text-wine">{c.name}</h2><Link href={`/c/${c.slug}`} className="text-sm underline underline-offset-4">Shop {c.name}</Link></div>
            <SizeGuideTable guide={c.size_guide!} />
          </section>
        ))}
      </div>
      <p className="mt-14 bg-sand/60 p-5 text-sm leading-6">Between sizes or still unsure? Size up for comfort, and remember we offer size exchanges. <Link href="/pages/contact" className="underline">Ask us</Link> — we&apos;re happy to help.</p>
    </div>
  );
}
