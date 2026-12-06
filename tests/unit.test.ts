import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { computeTotals } from "@/lib/cart-math";
import { discountPercent, formatINR, rupeesToPaise } from "@/lib/money";
import { hashPassword, verifyPassword } from "@/lib/password";
import { productInputSchema } from "@/lib/product-input";
import { verifyPaymentSignature, verifyWebhookSignature } from "@/lib/razorpay";
import { slugify } from "@/lib/slug";
import { sizeSort } from "@/lib/catalog";
import { customerSchema } from "@/lib/validation";

describe("money", () => {
  it("converts without float drift", () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(formatINR(129900)).toContain("1,299");
  });
  it("computes honest discounts only", () => {
    expect(discountPercent(799, 999)).toBe(20);
    expect(discountPercent(999, 799)).toBe(0);
    expect(discountPercent(999, null)).toBe(0);
  });
});

describe("totals", () => {
  const rules = { shippingFee: 9900, freeShippingThreshold: 99900, codFee: 5000 };
  it("charges shipping below threshold", () => expect(computeTotals(50000, rules, "razorpay")).toEqual({ subtotal: 50000, shipping: 9900, cod: 0, total: 59900 }));
  it("free shipping at threshold", () => expect(computeTotals(99900, rules, "razorpay").shipping).toBe(0));
  it("adds COD fee", () => expect(computeTotals(99900, rules, "cod").total).toBe(104900));
  it("empty bag costs nothing", () => expect(computeTotals(0, rules, "cod").total).toBe(0));
  it("threshold 0 means never free", () => expect(computeTotals(10_000_000, { ...rules, freeShippingThreshold: 0 }, null).shipping).toBe(9900));
});

describe("slug & sizes", () => {
  it("slugifies", () => {
    expect(slugify("  Lace Bralette & Panty Set!! ")).toBe("lace-bralette-and-panty-set");
    expect(slugify("Café Crème")).toBe("cafe-creme");
    expect(slugify("***")).toBe("");
  });
  it("orders sizes naturally", () => {
    expect(["XL", "S", "M", "XXL", "L"].sort(sizeSort)).toEqual(["S", "M", "L", "XL", "XXL"]);
    expect(["36C", "34D", "32B", "34B"].sort(sizeSort)).toEqual(["32B", "34B", "34D", "36C"]);
  });
});

describe("customer validation", () => {
  const base = { name: "Asha Rao", email: "ASHA@Example.com ", phone: "+91 98765 43210", address1: "12 MG Road", address2: "", city: "Pune", state: "Maharashtra", pincode: "411001", note: "" };
  it("normalises phone and email", () => {
    const r = customerSchema.parse(base);
    expect(r.phone).toBe("9876543210");
    expect(r.email).toBe("asha@example.com");
  });
  it("rejects bad PIN, phone and state", () => {
    expect(customerSchema.safeParse({ ...base, pincode: "011001" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...base, state: "Atlantis" }).success).toBe(false);
  });
});

describe("product input", () => {
  const ok = { name: "Bra", categoryId: "00000000-0000-4000-8000-000000000000", price: 79900, mrp: null, status: "published", images: [{ url: "/media/a.webp" }], variants: [{ sku: "A-S", size: "S", stock: 1 }] };
  it("accepts a valid published product", () => expect(productInputSchema.safeParse(ok).success).toBe(true));
  it("blocks publishing without photos", () => expect(productInputSchema.safeParse({ ...ok, images: [] }).success).toBe(false));
  it("allows drafts without photos", () => expect(productInputSchema.safeParse({ ...ok, status: "draft", images: [] }).success).toBe(true));
  it("rejects MRP below price", () => expect(productInputSchema.safeParse({ ...ok, mrp: 100 }).success).toBe(false));
  it("rejects duplicate sizes and SKUs", () => {
    expect(productInputSchema.safeParse({ ...ok, variants: [{ sku: "A", size: "S", stock: 1 }, { sku: "B", size: "s", stock: 1 }] }).success).toBe(false);
    expect(productInputSchema.safeParse({ ...ok, variants: [{ sku: "A", size: "S", stock: 1 }, { sku: "A", size: "M", stock: 1 }] }).success).toBe(false);
  });
  it("rejects negative stock and foreign image URLs", () => {
    expect(productInputSchema.safeParse({ ...ok, variants: [{ sku: "A", size: "S", stock: -1 }] }).success).toBe(false);
    expect(productInputSchema.safeParse({ ...ok, images: [{ url: "javascript:alert(1)" }] }).success).toBe(false);
  });
});

describe("razorpay signatures", () => {
  it("verifies payment signature", () => {
    const sig = createHmac("sha256", "sec").update("order_1|pay_1").digest("hex");
    expect(verifyPaymentSignature("order_1", "pay_1", sig, "sec")).toBe(true);
    expect(verifyPaymentSignature("order_1", "pay_2", sig, "sec")).toBe(false);
    expect(verifyPaymentSignature("order_1", "pay_1", sig, "")).toBe(false);
  });
  it("verifies webhook signature", () => {
    const body = '{"event":"payment.captured"}';
    const sig = createHmac("sha256", "wh").update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, "wh")).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, "wh")).toBe(false);
  });
});

describe("passwords", () => {
  it("hashes and verifies", async () => {
    const h = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});
