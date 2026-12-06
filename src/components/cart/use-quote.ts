"use client";

import { useEffect, useRef, useState } from "react";
import { cart, type CartLine } from "./cart-store";

export type Quote = {
  lines: { variantId: string; slug: string; name: string; size: string; color: string; image: string | null; unitPrice: number; requested: number; available: number; quantity: number; problem: null | "unavailable" | "out_of_stock" | "reduced" }[];
  totals: { subtotal: number; shipping: number; cod: number; total: number };
  rules: { freeShippingThreshold: number; codEnabled: boolean; codFee: number; codMaxOrder: number };
};

/** Re-prices the bag against the server whenever it changes. Keeps the last good quote on network errors. */
export function useQuote(lines: CartLine[], paymentMethod: "cod" | "razorpay" | null = null) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const key = JSON.stringify(lines.map((l) => [l.variantId, l.quantity])) + paymentMethod;
  const seq = useRef(0);

  useEffect(() => {
    if (lines.length === 0) return;
    const id = ++seq.current;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/cart/quote", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
          body: JSON.stringify({ items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })), paymentMethod }),
        });
        const data = await res.json().catch(() => null);
        if (id !== seq.current) return;
        if (!res.ok || !data) { setError(data?.error ?? "Couldn't refresh prices."); return; }
        setQuote(data); setError(null);
        // Keep local snapshot fresh. Quantities above live stock are lowered automatically, with a notice.
        const q = data as Quote;
        const reduced = q.lines.filter((l) => l.problem === "reduced");
        if (reduced.length) setNotices((n) => [...new Set([...n, ...reduced.map((l) => `Only ${l.available} left of ${l.name} (${l.size}) — we updated your quantity.`)])]);
        cart.sync(q.lines.filter((l) => !l.problem || l.problem === "reduced").map((l) => ({ variantId: l.variantId, quantity: l.problem === "reduced" ? l.quantity : lines.find((x) => x.variantId === l.variantId)?.quantity ?? l.requested, price: l.unitPrice, name: l.name, image: l.image })));
      } catch (e) {
        if ((e as Error).name !== "AbortError" && id === seq.current) setError("You seem to be offline. Prices shown may be out of date.");
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const empty = lines.length === 0;
  // While a correction is in flight the quote still says "reduced": treat it as pending, not as an error to fix.
  const pendingFix = quote?.lines.some((l) => l.problem === "reduced") ?? false;
  return { quote: empty ? null : quote, error: empty ? null : error, loading: !empty && (loading || pendingFix), notices };
}
