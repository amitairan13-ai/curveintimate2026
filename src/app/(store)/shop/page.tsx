import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing } from "@/components/store/listing";
import { ListingSkeleton } from "@/components/store/skeletons";

export async function generateMetadata({ searchParams }: PageProps<"/shop">): Promise<Metadata> {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  return { title: q ? `Search: ${q}` : "Shop all lingerie", alternates: { canonical: "/shop" }, robots: q ? { index: false } : undefined };
}

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  return (
    <div className="container-page py-10 sm:py-14">
      <header className="mb-8">
        <p className="eyebrow">{q ? "Search" : "Collection"}</p>
        <h1 className="mt-2 font-serif text-4xl text-wine sm:text-5xl">{q ? `“${q}”` : "Shop all"}</h1>
      </header>
      <Suspense key={JSON.stringify(sp)} fallback={<ListingSkeleton />}>
        <Listing basePath="/shop" sp={sp} />
      </Suspense>
    </div>
  );
}
