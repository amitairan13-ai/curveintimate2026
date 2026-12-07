"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { trackEcommerce, track, rupees } from "@/components/analytics/track";
import { favourites, leadState, useIsFavourite, visitorId } from "@/components/favourites/fav-store";
import { toast } from "@/components/ui/toast";
import { CloseIcon, HeartIcon } from "@/components/ui/icons";

type Item = { productId: string; slug: string; name: string; image: string | null; price: number };

async function report(productId: string, action: "add" | "remove"): Promise<{ needContact?: boolean }> {
  try {
    const res = await fetch("/api/favourites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, visitorId: visitorId(), action }), keepalive: true });
    return res.ok ? await res.json() : {};
  } catch {
    return {}; // offline: the favourite is still saved on the device
  }
}

/** Heart toggle. `variant="card"` floats over a product photo; `"inline"` sits next to Add to bag. */
export function FavouriteButton({ item, variant = "inline" }: { item: Item; variant?: "card" | "inline" }) {
  const saved = useIsFavourite(item.productId);
  const [askContact, setAskContact] = useState(false);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (saved) {
      favourites.remove(item.productId);
      void report(item.productId, "remove");
      return;
    }
    favourites.add(item);
    trackEcommerce("add_to_wishlist", [{ item_id: item.productId, item_name: item.name, price: rupees(item.price), quantity: 1 }]);
    const r = await report(item.productId, "add");
    if (r.needContact && !leadState.get()) setAskContact(true);
    else toast("Saved to your favourites ♥", "success");
  }

  const label = saved ? `Remove ${item.name} from favourites` : `Save ${item.name} to favourites`;
  return (
    <>
      {variant === "card" ? (
        <button type="button" onClick={toggle} aria-pressed={saved} aria-label={label} title={saved ? "Saved" : "Save"}
          className="absolute right-2 top-2 z-10 inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-wine shadow-sm transition hover:scale-105 hover:bg-white">
          <HeartIcon className="size-[18px]" filled={saved} />
        </button>
      ) : (
        <button type="button" onClick={toggle} aria-pressed={saved} aria-label={label}
          className={`inline-flex min-h-12 items-center justify-center gap-2 border px-4 text-sm transition-colors ${saved ? "border-plum bg-plum/5 text-plum" : "border-line bg-white hover:border-ink"}`}>
          <HeartIcon className="size-5" filled={saved} /> {saved ? "Saved" : "Save"}
        </button>
      )}
      {askContact && <ContactDialog productName={item.name} onClose={() => setAskContact(false)} />}
    </>
  );
}

function ContactDialog({ productName, onClose }: { productName: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function dismiss() { leadState.set("dismissed"); onClose(); toast("Saved to your favourites ♥", "success"); }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/favourites/contact", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId(), name: f.get("name"), phone: f.get("phone"), email: f.get("email"), consent: f.get("consent") === "on", website: f.get("website") }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "Please try again."); setBusy(false); return; }
      leadState.set("given");
      track("generate_lead", { method: "favourite" });
      toast("Thank you! Our team will be in touch ♥", "success");
      onClose();
    } catch {
      setError("No connection — please try again."); setBusy(false);
    }
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="fav-h" className="fixed inset-0 z-[70] flex animate-fade-in items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={dismiss}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 bg-ivory p-6 shadow-xl sm:rounded-md" noValidate>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="fav-h" className="font-serif text-3xl text-wine">Saved ♥</h2>
            <p className="mt-1 text-sm leading-6 text-muted">Want help with “{productName}” — sizing, colours or an offer when it&apos;s back? Leave your details and our team will reach out.</p>
          </div>
          <button type="button" onClick={dismiss} className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center" aria-label="No thanks"><CloseIcon /></button>
        </div>
        <div><label htmlFor="fav-name" className="field-label">Name</label><input ref={first} id="fav-name" name="name" autoComplete="name" maxLength={100} required className="input" /></div>
        <div><label htmlFor="fav-phone" className="field-label">WhatsApp / mobile</label><input id="fav-phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} className="input" /></div>
        <div><label htmlFor="fav-email" className="field-label">Email <span className="font-normal text-muted">(optional)</span></label><input id="fav-email" name="email" type="email" inputMode="email" autoComplete="email" maxLength={160} className="input" /></div>
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" className="mt-0.5 size-4 accent-plum" />
          <span>Also send me offers and new arrivals. <span className="text-muted">Unsubscribe anytime.</span></span></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button disabled={busy} className="btn-primary flex-1">{busy ? "Please wait…" : "Send"}</button>
          <button type="button" onClick={dismiss} className="btn-ghost">No thanks</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
