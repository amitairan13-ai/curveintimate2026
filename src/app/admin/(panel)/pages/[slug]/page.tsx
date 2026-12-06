import { notFound } from "next/navigation";
import { PageEditor } from "@/components/admin/page-editor";
import { getPage } from "@/lib/catalog";

export const metadata = { title: "Edit page" };

export default async function EditPage({ params }: PageProps<"/admin/pages/[slug]">) {
  const { slug } = await params;
  if (slug === "new") return <PageEditor isNew initial={{ slug: "", title: "", body: "" }} />;
  const p = await getPage(slug);
  if (!p) notFound();
  return <PageEditor isNew={false} initial={{ slug: p.slug, title: p.title, body: p.body }} />;
}
