import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/store/feedback-form";
import { getFeedbackByToken } from "@/lib/feedback";

export const metadata: Metadata = { title: "Your feedback", robots: { index: false, follow: false } };

export default async function FeedbackPage({ params }: PageProps<"/feedback/[token]">) {
  const { token } = await params;
  const f = await getFeedbackByToken(token).catch(() => null);
  if (!f) notFound();
  const first = f.customer_name.split(" ")[0] || "there";
  return (
    <div className="container-page max-w-xl py-12 sm:py-16">
      <p className="eyebrow">Order {f.order_number}</p>
      {f.submitted_at ? (
        <>
          <h1 className="mt-2 font-serif text-4xl text-wine">Thank you, {first}!</h1>
          <p className="mt-4 text-muted">We&apos;ve received your feedback{f.rating ? ` (${f.rating}/5)` : ""}. It really helps us.</p>
          <Link href="/shop" className="btn-primary mt-8">Continue shopping</Link>
        </>
      ) : (
        <>
          <h1 className="mt-2 font-serif text-4xl text-wine">How did we do, {first}?</h1>
          {f.items.length > 0 && <p className="mt-3 text-sm text-muted">{f.items.join(" · ")}</p>}
          <FeedbackForm token={token} />
        </>
      )}
    </div>
  );
}
