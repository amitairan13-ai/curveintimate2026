import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { Toaster } from "@/components/ui/toast";
import { getSettings } from "@/lib/settings";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { env } from "@/lib/env";
import { listCategories } from "@/lib/catalog";
import { getCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [settings, categories, customer] = await Promise.all([
    getSettings(),
    listCategories({ activeOnly: true }).catch((err) => {
      console.error("[layout] categories unavailable:", err);
      return [];
    }),
    getCustomer(),
  ]);
  return (
    <>
      <Header brandName={settings.brandName} announcement={settings.announcement} categories={categories} customerName={customer ? customer.name.split(" ")[0] || "there" : null} />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer s={settings} />
      <Toaster />
      {(settings.gaMeasurementId || env.gaId()) && <GoogleAnalytics id={(settings.gaMeasurementId || env.gaId() || "").toUpperCase()} />}
    </>
  );
}
