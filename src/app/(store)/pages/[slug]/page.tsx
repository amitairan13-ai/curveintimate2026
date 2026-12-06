import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RichText } from "@/components/store/rich-text";
import { getPage } from "@/lib/catalog";

export async function generateMetadata({ params }: PageProps<"/pages/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPage(slug).catch(() => null);
  return { title: p?.title ?? "Not found" };
}

export default async function ContentPage({ params }: PageProps<"/pages/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) notFound();
  const page = await getPage(slug);
  if (!page) notFound();
  return (
    <article className="container-page max-w-3xl py-12 sm:py-16">
      <h1 className="font-serif text-5xl text-wine">{page.title}</h1>
      <p className="mt-2 text-xs text-muted">Last updated {new Date(page.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
      <div className="mt-8"><RichText text={page.body} /></div>
    </article>
  );
}
