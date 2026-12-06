import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { Toaster } from "@/components/ui/toast";
import { getSettings } from "@/lib/settings";
import { listCategories } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [settings, categories] = await Promise.all([
    getSettings(),
    listCategories({ activeOnly: true }).catch((err) => {
      console.error("[layout] categories unavailable:", err);
      return [];
    }),
  ]);
  return (
    <>
      <Header brandName={settings.brandName} announcement={settings.announcement} categories={categories} />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer s={settings} />
      <Toaster />
    </>
  );
}
