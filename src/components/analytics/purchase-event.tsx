"use client";

import { useEffect } from "react";
import { rupees, trackEcommerce, type GaItem } from "./track";

/** Sends the GA4 `purchase` event once per order (guarded in localStorage so refreshes don't double count). */
export function PurchaseEvent({ orderNumber, total, shipping, items }: {
  orderNumber: string; total: number; shipping: number;
  items: { id: string; name: string; variant: string; price: number; quantity: number }[];
}) {
  useEffect(() => {
    const key = `ci_purchase_${orderNumber}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      // storage blocked: still send once for this page view
    }
    const gaItems: GaItem[] = items.map((i) => ({ item_id: i.id, item_name: i.name, item_variant: i.variant, price: rupees(i.price), quantity: i.quantity }));
    trackEcommerce("purchase", gaItems, { transaction_id: orderNumber, value: rupees(total), shipping: rupees(shipping) });
  }, [orderNumber, total, shipping, items]);
  return null;
}
