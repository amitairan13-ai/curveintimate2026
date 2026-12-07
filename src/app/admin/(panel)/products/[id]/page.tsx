import { notFound } from "next/navigation";
import { ProductEditor } from "@/components/admin/product-editor";
import { getProduct, listCategories } from "@/lib/catalog";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [p, categories] = await Promise.all([getProduct({ id }, { includeUnpublished: true }), listCategories()]);
  if (!p) notFound();
  return (
    <ProductEditor
      key={p.id}
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      initial={{
        id: p.id, name: p.name, slug: p.slug, categoryId: p.category?.id ?? null, description: p.description, fabric: p.fabric, care: p.care,
        fitNotes: p.fit_notes, modelInfo: p.model_info, specs: p.specs, price: p.price, mrp: p.mrp, status: p.status,
        isFeatured: p.is_featured, isNew: p.is_new, tags: p.tags, seoTitle: p.seo_title, seoDescription: p.seo_description,
        sizeGuide: p.size_guide, videoUrl: p.video_url,
        images: p.images.map((i) => ({ url: i.url, alt: i.alt === p.name ? "" : i.alt, color: i.color, width: i.width, height: i.height })),
        variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, size: v.size, color: v.color, colorHex: v.color_hex, stock: v.stock, stockBase: v.stock, isActive: v.is_active })),
      }}
    />
  );
}
