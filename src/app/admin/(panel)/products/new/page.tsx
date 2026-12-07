import { ProductEditor } from "@/components/admin/product-editor";
import { listCategories } from "@/lib/catalog";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const categories = await listCategories();
  return (
    <ProductEditor
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      initial={{ name: "", slug: "", categoryId: categories.length === 1 ? categories[0].id : null, description: "", fabric: "", care: "", fitNotes: "", modelInfo: "", specs: [], price: 0, mrp: null, status: "draft", isFeatured: false, isNew: true, tags: [], seoTitle: "", seoDescription: "", images: [], variants: [], sizeGuide: null, videoUrl: "" }}
    />
  );
}
