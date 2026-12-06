import { notFound } from "next/navigation";
import { PrintButton } from "@/components/admin/print-button";
import { formatINR } from "@/lib/money";
import { getOrder } from "@/lib/order-view";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Packing slip" };

export default async function Slip({ params }: PageProps<"/admin/orders/[id]/slip">) {
  const { id } = await params;
  const [o, s] = await Promise.all([getOrder(id), getSettings()]);
  if (!o) notFound();
  return (
    <div className="mx-auto max-w-2xl bg-white p-8 text-sm print:p-0">
      <div className="flex items-start justify-between"><div><p className="font-serif text-3xl text-wine">{s.brandName}</p><p className="text-muted">{s.businessAddress}</p></div>
        <div className="text-right"><p className="text-lg font-semibold">{o.order_number}</p><p>{new Date(o.created_at).toLocaleDateString("en-IN")}</p><p>{o.payment_method === "cod" ? `COD — collect ${formatINR(o.total)}` : "PREPAID"}</p></div></div>
      <div className="mt-6 border p-4"><p className="font-semibold">Ship to</p><p>{o.customer_name}<br />{o.address_line1}{o.address_line2 && <>, {o.address_line2}</>}<br />{o.city}, {o.state} — {o.pincode}<br />Phone: {o.customer_phone}</p></div>
      <table className="mt-6 w-full border-collapse"><thead><tr className="border-b text-left"><th className="py-2">Item</th><th>SKU</th><th>Size</th><th className="text-right">Qty</th></tr></thead>
        <tbody>{o.items.map((it, i) => <tr key={i} className="border-b"><td className="py-2">{it.name}{it.color ? ` (${it.color})` : ""}</td><td>{it.sku}</td><td>{it.size}</td><td className="text-right">{it.quantity}</td></tr>)}</tbody></table>
      <p className="mt-8 text-xs text-muted">Thank you for shopping with {s.brandName}! Questions: {s.contactEmail} {s.contactPhone}</p>
      <PrintButton />
    </div>
  );
}
