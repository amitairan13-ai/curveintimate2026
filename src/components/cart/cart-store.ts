"use client";

import { useSyncExternalStore } from "react";
import { MAX_LINES, MAX_QTY_PER_LINE } from "@/lib/cart-math";

export type CartLine = {
  variantId: string;
  quantity: number;
  // Display snapshot only — the server re-prices everything at checkout.
  slug: string;
  name: string;
  size: string;
  color: string;
  price: number;
  image: string | null;
};

const KEY = "ci_cart_v1";
const EMPTY: CartLine[] = [];
let cache: CartLine[] | null = null;
const listeners = new Set<() => void>();

function isLine(x: unknown): x is CartLine {
  if (!x || typeof x !== "object") return false;
  const l = x as Record<string, unknown>;
  return typeof l.variantId === "string" && /^[0-9a-f-]{36}$/i.test(l.variantId) && Number.isInteger(l.quantity) && (l.quantity as number) > 0;
}

function read(): CartLine[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw)
      ? raw.filter(isLine).slice(0, MAX_LINES).map((l) => ({
          ...l,
          quantity: Math.min(l.quantity, MAX_QTY_PER_LINE),
          name: String(l.name ?? ""), size: String(l.size ?? ""), color: String(l.color ?? ""),
          slug: String(l.slug ?? ""), price: Number(l.price) || 0, image: typeof l.image === "string" ? l.image : null,
        }))
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: CartLine[]) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full / private mode — keep in memory */
  }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useCartCount(): number {
  return useCart().reduce((n, l) => n + l.quantity, 0);
}

export const cart = {
  add(line: Omit<CartLine, "quantity">, quantity = 1): { ok: boolean; message?: string } {
    const lines = read();
    const existing = lines.find((l) => l.variantId === line.variantId);
    if (!existing && lines.length >= MAX_LINES) return { ok: false, message: "Your bag is full" };
    const qty = Math.min((existing?.quantity ?? 0) + quantity, MAX_QTY_PER_LINE);
    write(existing ? lines.map((l) => (l.variantId === line.variantId ? { ...l, ...line, quantity: qty } : l)) : [...lines, { ...line, quantity: qty }]);
    return { ok: true };
  },
  setQuantity(variantId: string, quantity: number) {
    const q = Math.max(0, Math.min(Math.floor(quantity), MAX_QTY_PER_LINE));
    write(q === 0 ? read().filter((l) => l.variantId !== variantId) : read().map((l) => (l.variantId === variantId ? { ...l, quantity: q } : l)));
  },
  remove(variantId: string) {
    write(read().filter((l) => l.variantId !== variantId));
  },
  /** Apply server truth (prices, availability) to the local snapshot. */
  sync(updates: { variantId: string; quantity: number; price: number; name: string; image: string | null }[]) {
    const map = new Map(updates.map((u) => [u.variantId, u]));
    write(
      read()
        .map((l) => {
          const u = map.get(l.variantId);
          return u ? { ...l, quantity: u.quantity, price: u.price, name: u.name || l.name, image: u.image ?? l.image } : l;
        })
        .filter((l) => l.quantity > 0),
    );
  },
  clear() {
    write([]);
  },
};
