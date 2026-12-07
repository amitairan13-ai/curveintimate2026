import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGrid } from "@/components/store/product-card";
import { ProductView } from "@/components/store/product-view";
import { getProduct, listProducts, sizeSort } from "@/lib/catalog";
import { formatINR } from "@/lib/money";
import { getSettings, getStoreSizeGuide } from "@/lib/settings";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct({ slug }).catch(() => null);
  if (!p) return { title: "Product not found" };
  const description = p.seo_description || p.description.slice(0, 160) || `${p.name} — ${formatINR(p.price)}`;
  return {
    title: p.seo_title || p.name,
    description,
    alternates: { canonical: `/p/${p.slug}` },
    openGraph: { title: p.name, description, images: p.images.slice(0, 1).map((i) => ({ url: i.url, alt: i.alt })) },
  };
}

function Section({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-line py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold uppercase tracking-widest">
        {title}<span className="text-xl font-light transition-transform group-open:rotate-45" aria-hidden>+</span>
      </summary>
      <div className="pb-5 text-[15px] leading-7 text-ink/85">{children}</div>
    </details>
  );
}

export default async function ProductPage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const [product, s, storeGuide] = await Promise.all([getProduct({ slug }), getSettings(), getStoreSizeGuide()]);
  if (!product) notFound();

  const sortedSizes = [...new Set(product.variants.filter((v) => v.is_active).map((v) => v.size))].sort(sizeSort);
  const related = product.category
    ? (await listProducts({ categoryId: product.category.id, limit: 5 }).catch(() => ({ items: [] }))).items.filter((p) => p.id !== product.id).slice(0, 4)
    : [];
  const inStock = product.variants.some((v) => v.is_active && v.stock > 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.images.map((i) => i.url),
    sku: product.variants[0]?.sku,
    brand: { "@type": "Brand", name: s.brandName },
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: (product.price / 100).toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `/p/${product.slug}`,
    },
  };

  return (
    <div className="container-page py-6 sm:py-10">
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:text-ink">Home</Link></li><li aria-hidden>/</li>
          {product.category && <><li><Link href={`/c/${product.category.slug}`} className="hover:text-ink">{product.category.name}</Link></li><li aria-hidden>/</li></>}
          <li aria-current="page" className="text-ink">{product.name}</li>
        </ol>
      </nav>

      <ProductView
        product={product}
        sortedSizes={sortedSizes}
        // Most specific chart wins: this product's own, then its category's, then the store chart.
        sizeGuide={product.size_guide ?? product.category?.size_guide ?? storeGuide}
        guideCaption={product.size_guide ? `${product.name} sizes` : product.category?.size_guide ? `${product.category.name} sizes` : undefined}
        categoryName={product.category?.name ?? null}
        lowStockThreshold={s.lowStockThreshold}
      />

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
        <div>
          {product.description && <Section title="Description" open><p className="whitespace-pre-line">{product.description}</p></Section>}
          {(product.specs.length > 0 || product.fabric) && (
            <Section title="Product details" open={!product.description}>
              <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-6 gap-y-2">
                {product.fabric && <><dt className="text-muted">Fabric</dt><dd>{product.fabric}</dd></>}
                {product.specs.map((sp, i) => (<div key={i} className="contents"><dt className="text-muted">{sp.label}</dt><dd>{sp.value}</dd></div>))}
              </dl>
            </Section>
          )}
          {product.care && <Section title="Care"><p className="whitespace-pre-line">{product.care}</p></Section>}
          <Section title="Delivery & returns">
            <ul className="list-disc space-y-1 pl-5">
              <li>Dispatched in {s.dispatchDays}; delivered in {s.deliveryDays}.</li>
              <li>{s.freeShippingThreshold > 0 ? `Free shipping on orders over ${formatINR(s.freeShippingThreshold)}; otherwise ${formatINR(s.shippingFee)}.` : `Shipping: ${formatINR(s.shippingFee)}.`}</li>
              {s.codEnabled && <li>Cash on delivery available.</li>}
              <li>{s.returnsSummary} <Link href="/pages/returns">Full policy</Link></li>
            </ul>
          </Section>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20" aria-labelledby="rel-h">
          <h2 id="rel-h" className="mb-8 font-serif text-3xl text-wine">You may also like</h2>
          <ProductGrid items={related} />
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
