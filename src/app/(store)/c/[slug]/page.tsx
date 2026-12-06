import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Listing } from "@/components/store/listing";
import { ListingSkeleton } from "@/components/store/skeletons";
import { getCategoryBySlug } from "@/lib/catalog";

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategoryBySlug(slug).catch(() => null);
  if (!c) return { title: "Not found" };
  return { title: c.name, description: c.description || `Shop ${c.name} at Curve Intimate.`, alternates: { canonical: `/c/${c.slug}` } };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  return (
    <div className="container-page py-10 sm:py-14">
      <header className="mb-8 max-w-2xl">
        <p className="eyebrow">Collection</p>
        <h1 className="mt-2 font-serif text-4xl text-wine sm:text-5xl">{category.name}</h1>
        {category.description && <p className="mt-3 leading-7 text-ink/80">{category.description}</p>}
      </header>
      <Suspense key={JSON.stringify(sp)} fallback={<ListingSkeleton />}>
        <Listing basePath={`/c/${category.slug}`} sp={sp} categoryId={category.id} />
      </Suspense>
    </div>
  );
}
