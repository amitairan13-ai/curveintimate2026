import type { Metadata } from "next";
import Link from "next/link";
import { findByToken, unsubscribe } from "@/lib/subscribers";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

async function unsubscribeAction(fd: FormData) {
  "use server";
  const { redirect } = await import("next/navigation");
  const token = String(fd.get("token") ?? "");
  await unsubscribe(token).catch((e) => console.error("[unsubscribe]", e));
  redirect(`/unsubscribe/${encodeURIComponent(token)}?done=1`);
}

/** A button (not a bare link) so email scanners that open links can't unsubscribe people by accident. */
export default async function UnsubscribePage({ params, searchParams }: PageProps<"/unsubscribe/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const sub = await findByToken(token).catch(() => null);
  const who = sub?.email ?? sub?.phone ?? null;
  const active = !!sub && (sub.email_opt_in || sub.phone_opt_in);
  return (
    <div className="container-page max-w-lg py-16 text-center">
      <h1 className="font-serif text-4xl text-wine">{sp.done === "1" || (sub && !active) ? "You're unsubscribed" : "Unsubscribe"}</h1>
      {!sub ? (
        <p className="mt-4 text-muted">This link isn&apos;t valid any more. To stop messages, reply STOP or <Link href="/pages/contact" className="underline">contact us</Link>.</p>
      ) : active && sp.done !== "1" ? (
        <form action={unsubscribeAction} className="mt-6 space-y-4">
          <input type="hidden" name="token" value={token} />
          <p className="text-muted">Stop offers and updates to <b className="text-ink">{who}</b> by email, SMS and WhatsApp? Order updates will still reach you.</p>
          <button className="btn-primary">Unsubscribe</button>
        </form>
      ) : (
        <p className="mt-4 text-muted">You won&apos;t receive offers at <b className="text-ink">{who}</b> any more. Changed your mind? Sign up again at the bottom of any page.</p>
      )}
      <Link href="/" className="btn-secondary mt-8">Back to the shop</Link>
    </div>
  );
}
