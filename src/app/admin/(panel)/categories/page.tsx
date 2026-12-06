import { CategoryManager } from "@/components/admin/category-manager";
import { listCategories } from "@/lib/catalog";
import { sql } from "@/lib/db";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const [cats, counts] = await Promise.all([
    listCategories(),
    sql()<{ category_id: string; n: number }[]>`SELECT category_id, count(*)::int AS n FROM products WHERE status <> 'archived' AND category_id IS NOT NULL GROUP BY category_id`,
  ]);
  return <CategoryManager categories={cats} counts={Object.fromEntries(counts.map((c) => [c.category_id, c.n]))} />;
}
