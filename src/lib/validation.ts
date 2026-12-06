import { z } from "zod";
import { MAX_LINES, MAX_QTY_PER_LINE } from "./cart-math";

export const cartLineSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});
export const cartSchema = z.array(cartLineSchema).min(1, "Your bag is empty").max(MAX_LINES);
export type CartLineInput = z.infer<typeof cartLineSchema>;

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(100),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(160),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
  address1: z.string().trim().min(5, "Please enter your house / street").max(200),
  address2: z.string().trim().max(200).default(""),
  city: z.string().trim().min(2, "Please enter your city").max(80),
  state: z.enum(INDIAN_STATES, { message: "Please choose your state" }),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  note: z.string().trim().max(500).default(""),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const checkoutSchema = z.object({
  customer: customerSchema,
  items: cartSchema,
  paymentMethod: z.enum(["cod", "razorpay"]),
  idempotencyKey: z.string().min(16).max(64).regex(/^[A-Za-z0-9_-]+$/),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;
