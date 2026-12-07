"use client";

import Link from "next/link";
import { useState } from "react";
import { track } from "@/components/analytics/track";

/** Footer sign-up for offers & updates by email and/or WhatsApp/SMS. */
export function NewsletterForm() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const phone = String(f.get("phone") ?? "").trim();
    if (!email && !phone) { setError("Enter your email or mobile number."); return; }
    setState("busy"); setError(null);
    try {
      const res = await fetch("/api/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, phone, website: f.get("website") }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "Please try again."); setState("idle"); return; }
      track("generate_lead", { method: "footer" });
      setState("done");
    } catch {
      setError("No connection — please try again."); setState("idle");
    }
  }

  if (state === "done") return <p className="mt-4 text-sm text-ivory" role="status">You&apos;re on the list ♥ Watch out for offers and new arrivals.</p>;
  return (
    <form onSubmit={submit} className="mt-4 space-y-2" noValidate>
      <input name="email" type="email" autoComplete="email" inputMode="email" maxLength={160} placeholder="Email" aria-label="Email for offers"
        className="w-full rounded-sm border border-white/25 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-ivory/60 focus:border-white focus:outline-none" />
      <input name="phone" type="tel" autoComplete="tel-national" inputMode="numeric" maxLength={14} placeholder="WhatsApp / mobile (optional)" aria-label="Mobile number for offers"
        className="w-full rounded-sm border border-white/25 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-ivory/60 focus:border-white focus:outline-none" />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {error && <p className="text-xs text-rose" role="alert">{error}</p>}
      <button disabled={state === "busy"} className="w-full rounded-sm bg-ivory px-3 py-2.5 text-sm font-semibold uppercase tracking-wide text-wine hover:bg-white disabled:opacity-60">
        {state === "busy" ? "Please wait…" : "Get offers & updates"}
      </button>
      <p className="text-[11px] leading-4 text-ivory/60">By signing up you agree to receive offers and updates by email, SMS or WhatsApp. Unsubscribe anytime. <Link href="/pages/privacy" className="underline">Privacy</Link></p>
    </form>
  );
}
