"use client";

import Image from "next/image";
import Link from "next/link";
import { formatINR } from "@/lib/money";
import { MAX_QTY_PER_LINE } from "@/lib/cart-math";
import { cart, useCart } from "./cart-store";
import { useQuote } from "./use-quote";
import { LockIcon } from "@/components/ui/icons";

export function BagView() {
  const lines = useCart();
  const { quote, error, loading, notices } = useQuote(lines);

  if (lines.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="font-serif text-3xl text-wine">Your bag is empty</p>
        <p className="mt-3 text-muted">Find something you&apos;ll love wearing every day.</p>
        <Link href="/shop" className="btn-primary mt-8">Start shopping</Link>
      </div>
    );
  }

  const byId = new Map(quote?.lines.map((l) => [l.variantId, l]));
  const blocking = quote?.lines.some((l) => l.problem === "unavailable" || l.problem === "out_of_stock");
  const remaining = quote && quote.rules.freeShippingThreshold > 0 ? quote.rules.freeShippingThreshold - quote.totals.subtotal : 0;

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
      <div>
      {notices.length > 0 && (
        <ul className="mb-4 space-y-1 bg-sand/70 px-4 py-3 text-sm" role="status">{notices.map((n) => <li key={n}>{n}</li>)}</ul>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {lines.map((l) => {
          const q = byId.get(l.variantId);
          const price = q?.unitPrice ?? l.price;
          return (
            <li key={l.variantId} className="flex gap-4 py-5">
              <Link href={`/p/${l.slug}`} className="relative h-32 w-24 shrink-0 overflow-hidden bg-sand">
                {l.image && <Image src={l.image} alt="" fill sizes="96px" className="object-cover" />}
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-3">
                  <Link href={`/p/${l.slug}`} className="font-medium hover:text-plum">{q?.name ?? l.name}</Link>
                  <span className="font-semibold">{formatINR(price * l.quantity)}</span>
                </div>
                <p className="mt-1 text-sm text-muted">Size {l.size}{l.color ? ` · ${l.color}` : ""} · {formatINR(price)} each</p>
                {q?.problem === "unavailable" && <p className="mt-2 text-sm font-medium text-danger">No longer available — please remove.</p>}
                {q?.problem === "out_of_stock" && <p className="mt-2 text-sm font-medium text-danger">Sold out in this size — please remove.</p>}
                <div className="mt-auto flex items-center justify-between pt-3">
                  <div className="flex items-center border border-line bg-white">
                    <button type="button" className="size-10 text-lg" onClick={() => cart.setQuantity(l.variantId, l.quantity - 1)} aria-label="Decrease quantity">−</button>
                    <span className="w-8 text-center text-sm" aria-live="polite">{l.quantity}</span>
                    <button type="button" className="size-10 text-lg disabled:opacity-30" disabled={l.quantity >= MAX_QTY_PER_LINE || (q != null && l.quantity >= q.available)}
                      onClick={() => cart.setQuantity(l.variantId, l.quantity + 1)} aria-label="Increase quantity">+</button>
                  </div>
                  <button type="button" onClick={() => cart.remove(l.variantId)} className="text-sm underline underline-offset-4 hover:text-danger">Remove</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      </div>

      <aside className="h-fit bg-white p-6 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-sm font-semibold uppercase tracking-widest">Summary</h2>
        {remaining > 0 && <p className="mt-4 bg-sand/60 px-3 py-2 text-sm">Add {formatINR(remaining)} more for free shipping</p>}
        <dl className={`mt-5 space-y-3 text-sm transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{quote ? formatINR(quote.totals.subtotal) : "…"}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd>{quote ? (quote.totals.shipping === 0 ? "Free" : formatINR(quote.totals.shipping)) : "…"}</dd></div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total</dt><dd>{quote ? formatINR(quote.totals.total) : "…"}</dd></div>
        </dl>
        <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>
        {error && <p className="field-error mt-3" role="alert">{error}</p>}
        {blocking ? (
          <button type="button" disabled className="btn-primary mt-6 w-full">Fix items above to continue</button>
        ) : (
          <Link href="/checkout" aria-disabled={!quote || loading} className={`btn-primary mt-6 w-full ${!quote || loading ? "pointer-events-none opacity-50" : ""}`}><LockIcon /> Checkout</Link>
        )}
        <Link href="/shop" className="mt-4 block text-center text-sm underline underline-offset-4">Continue shopping</Link>
      </aside>
    </div>
  );
}
