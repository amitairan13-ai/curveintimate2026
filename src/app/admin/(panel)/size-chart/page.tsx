import type { Metadata } from "next";
import Link from "next/link";
import { StoreSizeChartForm } from "@/components/admin/store-size-chart-form";
import { getStoreSizeGuide } from "@/lib/settings";

export const metadata: Metadata = { title: "Size chart" };

export default async function SizeChartAdminPage() {
  const guide = await getStoreSizeGuide();
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-serif text-4xl text-wine">Size chart</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Your main size chart. It appears on the <Link href="/size-guide" target="_blank" className="underline">Fit &amp; size guide</Link> page
          and in the “Size guide” on every product page. Need a different chart for one product or one category?
          Open that product (Products → Edit → Size chart) or category and add its own chart — the most specific one is shown.
        </p>
      </div>
      <StoreSizeChartForm initial={guide} />
    </div>
  );
}
