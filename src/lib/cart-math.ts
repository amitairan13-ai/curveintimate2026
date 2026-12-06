/** Pure pricing logic shared by cart quote and checkout, so totals never disagree. */
export type ShippingRules = {
  shippingFee: number; // paise
  freeShippingThreshold: number; // paise, 0 = never free
  codFee: number; // paise
};

export function computeTotals(subtotal: number, rules: ShippingRules, method: "cod" | "razorpay" | null) {
  const shipping =
    subtotal === 0 ? 0 : rules.freeShippingThreshold > 0 && subtotal >= rules.freeShippingThreshold ? 0 : rules.shippingFee;
  const cod = method === "cod" && subtotal > 0 ? rules.codFee : 0;
  return { subtotal, shipping, cod, total: subtotal + shipping + cod };
}

export const MAX_QTY_PER_LINE = 10;
export const MAX_LINES = 30;
