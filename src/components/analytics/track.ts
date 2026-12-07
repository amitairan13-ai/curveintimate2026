"use client";

type Gtag = (...args: unknown[]) => void;
declare global { interface Window { gtag?: Gtag; dataLayer?: unknown[] } }

export type GaItem = { item_id: string; item_name: string; item_variant?: string; item_category?: string; price: number; quantity: number };

/** Sends a Google Analytics event if GA is on. Never throws. Prices are passed in paise and sent in rupees. */
export function track(event: string, params: Record<string, unknown> = {}) {
  try {
    window.gtag?.("event", event, params);
  } catch {
    // analytics must never break the shop
  }
}

export const rupees = (paise: number) => Math.round(paise) / 100;

export function trackEcommerce(event: "view_item" | "add_to_cart" | "add_to_wishlist" | "begin_checkout" | "purchase" | "remove_from_cart",
  items: GaItem[], extra: Record<string, unknown> = {}) {
  const value = items.reduce((s, i) => s + i.price * i.quantity, 0);
  track(event, { currency: "INR", value: Math.round(value * 100) / 100, items, ...extra });
}

export const CONSENT_KEY = "ci_consent";
