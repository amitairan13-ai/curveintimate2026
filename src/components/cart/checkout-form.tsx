"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatINR } from "@/lib/money";
import { LockIcon } from "@/components/ui/icons";
import { cart, useCart } from "./cart-store";
import { useQuote } from "./use-quote";
import { rupees, trackEcommerce } from "@/components/analytics/track";

type Fields = { name: string; email: string; phone: string; address1: string; address2: string; city: string; state: string; pincode: string; note: string };
const EMPTY: Fields = { name: "", email: "", phone: "", address1: "", address2: "", city: "", state: "", pincode: "", note: "" };
const DRAFT_KEY = "ci_checkout_draft";

declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void } }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

function newKey() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function CheckoutForm({ states, onlineEnabled, codEnabled, prefill }: { states: string[]; onlineEnabled: boolean; codEnabled: boolean; prefill?: Partial<Fields> }) {
  const router = useRouter();
  const lines = useCart();
  const [f, setF] = useState<Fields>(EMPTY);
  const [method, setMethod] = useState<"cod" | "razorpay">(onlineEnabled ? "razorpay" : "cod");
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const { quote, error: quoteError, loading: quoteLoading, notices } = useQuote(lines, method);

  // A new idempotency key whenever the bag changes; reused on retries of the same bag.
  const cartKey = JSON.stringify(lines.map((l) => [l.variantId, l.quantity]));
  const idemKey = useMemo(() => (typeof window === "undefined" ? "" : newKey()), [cartKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Saved account details first, then anything typed earlier in this visit (non-empty values only).
    let draft: Partial<Fields> = {};
    try { const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null"); if (d && typeof d === "object") draft = d; } catch { /* ignore */ }
    const typed = Object.fromEntries(Object.entries(draft).filter(([k, v]) => k in EMPTY && typeof v === "string" && v.trim() !== ""));
    setF({ ...EMPTY, ...(prefill ?? {}), ...typed });
    setHydrated(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- load once on mount
  const [checkoutTracked, setCheckoutTracked] = useState(false);
  useEffect(() => {
    if (!hydrated || checkoutTracked || lines.length === 0) return;
    setCheckoutTracked(true);
    trackEcommerce("begin_checkout", lines.map((l) => ({ item_id: l.slug || l.variantId, item_name: l.name, item_variant: l.size, price: rupees(l.price), quantity: l.quantity })));
  }, [hydrated, checkoutTracked, lines]);
  useEffect(() => { if (hydrated) try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(f)); } catch { /* ignore */ } }, [f, hydrated]);

  const codTooLarge = quote ? quote.rules.codMaxOrder > 0 && quote.totals.total > quote.rules.codMaxOrder : false;
  const codAvailable = codEnabled && !codTooLarge;
  useEffect(() => { if (method === "cod" && !codAvailable && onlineEnabled) setMethod("razorpay"); }, [codAvailable, method, onlineEnabled]);

  if (hydrated && lines.length === 0 && !submitting) {
    return (
      <div className="py-16 text-center">
        <p className="font-serif text-3xl text-wine">Your bag is empty</p>
        <Link href="/shop" className="btn-primary mt-8">Shop now</Link>
      </div>
    );
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    if (!codAvailable && !onlineEnabled) return setFormError("No payment method is available right now. Please contact us.");
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer: f, items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })), paymentMethod: method, idempotencyKey: idemKey, marketing }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.fieldErrors) {
          setErrors(data.fieldErrors);
          const first = Object.keys(data.fieldErrors)[0];
          document.getElementById(`f-${first}`)?.focus();
        }
        setFormError(data.error ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }
      if (data.next === "confirmation") {
        cart.clear();
        sessionStorage.removeItem(DRAFT_KEY);
        router.replace(`/order/${data.orderId}?new=1`);
        return;
      }
      // Online payment
      const ok = await loadRazorpay();
      if (!ok || !window.Razorpay) {
        setFormError("Couldn't load the payment window. Check your connection and try again — your items are held for 30 minutes.");
        setSubmitting(false);
        return;
      }
      const rz = data.razorpay;
      const instance = new window.Razorpay({
        key: rz.key, order_id: rz.orderId, amount: rz.amount, currency: rz.currency, name: rz.name, description: `Order ${data.orderNumber}`,
        prefill: rz.prefill, theme: { color: "#5A1F2B" },
        handler: async (resp: Record<string, string>) => {
          const v = await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(resp) }).catch(() => null);
          cart.clear();
          sessionStorage.removeItem(DRAFT_KEY);
          router.replace(`/order/${data.orderId}?new=1${v && v.ok ? "" : "&verify=pending"}`);
        },
        modal: { ondismiss: () => { setSubmitting(false); setFormError("Payment was cancelled. Your items are held for 30 minutes — tap Pay to try again."); } },
      });
      instance.on("payment.failed", () => setFormError("Payment failed. No money was taken — please try again or choose another method."));
      instance.open();
    } catch {
      setFormError("Network error — please check your connection and try again. You won't be charged twice.");
      setSubmitting(false);
    }
  }

  const input = (k: keyof Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div>
      <label htmlFor={`f-${k}`} className="field-label">{label}{props.required !== false && <span className="text-danger" aria-hidden> *</span>}</label>
      <input id={`f-${k}`} name={k} value={f[k]} onChange={set(k)} className="input" aria-invalid={Boolean(errors[k])} aria-describedby={errors[k] ? `e-${k}` : undefined} required {...props} />
      {hint && !errors[k] && <p className="field-hint">{hint}</p>}
      {errors[k] && <p id={`e-${k}`} className="field-error">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px]">
      <div className="space-y-10">
        <fieldset className="space-y-4">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-widest">Contact</legend>
          {input("name", "Full name", { autoComplete: "name", maxLength: 100 })}
          <div className="grid gap-4 sm:grid-cols-2">
            {input("email", "Email", { type: "email", autoComplete: "email", inputMode: "email", maxLength: 160 }, "For your order confirmation")}
            {input("phone", "Mobile number", { type: "tel", autoComplete: "tel-national", inputMode: "tel", maxLength: 14, placeholder: "10-digit mobile" }, "For delivery updates")}
          </div>
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-widest">Delivery address</legend>
          {input("address1", "House / flat, street", { autoComplete: "address-line1", maxLength: 200 })}
          {input("address2", "Area, landmark", { autoComplete: "address-line2", maxLength: 200, required: false })}
          <div className="grid gap-4 sm:grid-cols-3">
            {input("pincode", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6, pattern: "[0-9]*" })}
            {input("city", "City", { autoComplete: "address-level2", maxLength: 80 })}
            <div>
              <label htmlFor="f-state" className="field-label">State<span className="text-danger" aria-hidden> *</span></label>
              <select id="f-state" value={f.state} onChange={set("state")} className="input" aria-invalid={Boolean(errors.state)} autoComplete="address-level1" required>
                <option value="">Select…</option>
                {states.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {errors.state && <p className="field-error">{errors.state}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="f-note" className="field-label">Delivery note <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="f-note" value={f.note} onChange={set("note")} rows={2} maxLength={500} className="input" />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 size-4 accent-plum" />
            <span>Send me offers, new arrivals and updates by email, SMS or WhatsApp. <span className="text-muted">Unsubscribe anytime.</span></span>
          </label>
        </fieldset>
        <fieldset>
          <legend className="mb-4 text-sm font-semibold uppercase tracking-widest">Payment</legend>
          <div className="space-y-3">
            {onlineEnabled && (
              <label className={`flex cursor-pointer items-start gap-3 border bg-white p-4 ${method === "razorpay" ? "border-plum ring-1 ring-plum" : "border-line"}`}>
                <input type="radio" name="pm" checked={method === "razorpay"} onChange={() => setMethod("razorpay")} className="mt-1 accent-plum" />
                <span><span className="font-medium">Pay online</span><span className="block text-sm text-muted">UPI, cards, net banking, wallets — secured by Razorpay</span></span>
              </label>
            )}
            {codEnabled && (
              <label className={`flex items-start gap-3 border bg-white p-4 ${!codAvailable ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${method === "cod" ? "border-plum ring-1 ring-plum" : "border-line"}`}>
                <input type="radio" name="pm" checked={method === "cod"} disabled={!codAvailable} onChange={() => setMethod("cod")} className="mt-1 accent-plum" />
                <span>
                  <span className="font-medium">Cash on delivery</span>
                  <span className="block text-sm text-muted">
                    {codTooLarge ? `Not available for orders above ${formatINR(quote!.rules.codMaxOrder)}` : quote && quote.rules.codFee > 0 ? `${formatINR(quote.rules.codFee)} COD fee applies` : "Pay when your order arrives"}
                  </span>
                </span>
              </label>
            )}
            {!codEnabled && !onlineEnabled && <p className="text-sm text-danger">Checkout is temporarily unavailable. Please contact us to order.</p>}
          </div>
        </fieldset>
      </div>

      <aside className="h-fit bg-white p-6 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-sm font-semibold uppercase tracking-widest">Your order</h2>
        <ul className="mt-5 space-y-4">
          {lines.map((l) => {
            const q = quote?.lines.find((x) => x.variantId === l.variantId);
            return (
              <li key={l.variantId} className="flex gap-3 text-sm">
                <div className="relative h-20 w-16 shrink-0 bg-sand">
                  {l.image && <Image src={l.image} alt="" fill sizes="64px" className="object-cover" />}
                  <span className="absolute -right-2 -top-2 inline-flex size-5 items-center justify-center rounded-full bg-ink text-[10px] text-white">{l.quantity}</span>
                </div>
                <div className="flex-1">
                  <p className="font-medium">{l.name}</p>
                  <p className="text-muted">{l.size}{l.color ? ` · ${l.color}` : ""}</p>
                  {q?.problem && <p className="text-danger">{q.problem === "reduced" ? `Only ${q.available} left` : "Unavailable"} — <Link href="/bag" className="underline">edit bag</Link></p>}
                </div>
                <p>{formatINR((q?.unitPrice ?? l.price) * l.quantity)}</p>
              </li>
            );
          })}
        </ul>
        <dl className="mt-6 space-y-3 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{quote ? formatINR(quote.totals.subtotal) : "…"}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{quote ? (quote.totals.shipping ? formatINR(quote.totals.shipping) : "Free") : "…"}</dd></div>
          {quote && quote.totals.cod > 0 && <div className="flex justify-between"><dt>COD fee</dt><dd>{formatINR(quote.totals.cod)}</dd></div>}
          <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total to pay</dt><dd>{quote ? formatINR(quote.totals.total) : "…"}</dd></div>
        </dl>
        {notices.map((n) => <p key={n} className="mt-3 bg-sand/70 px-3 py-2 text-sm">{n}</p>)}
        {quoteError && <p className="field-error mt-3">{quoteError}</p>}
        {formError && <p className="mt-4 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{formError}</p>}
        <button type="submit" disabled={submitting || !quote || quoteLoading || quote.lines.some((l) => l.problem) || (!codAvailable && !onlineEnabled)} className="btn-primary mt-6 w-full">
          <LockIcon />{submitting ? "Placing order…" : method === "cod" ? "Place order" : quote ? `Pay ${formatINR(quote.totals.total)}` : "Pay"}
        </button>
        <p className="mt-3 text-center text-xs text-muted">By placing your order you agree to our <Link href="/pages/terms" className="underline">terms</Link> and <Link href="/pages/returns" className="underline">returns policy</Link>.</p>
      </aside>
    </form>
  );
}
