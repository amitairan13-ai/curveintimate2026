import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const metadata: Metadata = { title: "Track your order" };

async function lookup(formData: FormData) {
  "use server";
  const num = String(formData.get("order") ?? "").trim().toUpperCase().replace(/\s/g, "");
  const phone = String(formData.get("phone") ?? "").replace(/\D/g, "").slice(-10);
  if (!(await rateLimit(`track:${await clientIp()}`, 20, 600))) redirect("/track?e=rate");
  if (!/^CI-\d{4,10}$/.test(num) || phone.length !== 10) redirect("/track?e=invalid");
  const rows = await sql()`SELECT id FROM orders WHERE order_number = ${num} AND customer_phone = ${phone}`;
  if (!rows[0]) redirect("/track?e=notfound");
  redirect(`/order/${rows[0].id}`);
}

const MSG: Record<string, string> = {
  invalid: "Please enter an order number like CI-100123 and your 10-digit mobile number.",
  notfound: "We couldn't find an order with those details. Please check and try again.",
  rate: "Too many attempts. Please wait a few minutes.",
};

export default async function TrackPage({ searchParams }: PageProps<"/track">) {
  const sp = await searchParams;
  const err = typeof sp.e === "string" ? MSG[sp.e] : undefined;
  return (
    <div className="container-page max-w-md py-16">
      <h1 className="font-serif text-4xl text-wine">Track your order</h1>
      <p className="mt-2 text-sm text-muted">Enter the order number from your confirmation and the mobile number used at checkout.</p>
      <form action={lookup} className="mt-8 space-y-4">
        <div><label htmlFor="order" className="field-label">Order number</label><input id="order" name="order" required placeholder="CI-100123" className="input uppercase" autoComplete="off" maxLength={14} /></div>
        <div><label htmlFor="phone" className="field-label">Mobile number</label><input id="phone" name="phone" type="tel" inputMode="tel" required className="input" autoComplete="tel-national" maxLength={14} /></div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <button className="btn-primary w-full">Find my order</button>
      </form>
    </div>
  );
}
