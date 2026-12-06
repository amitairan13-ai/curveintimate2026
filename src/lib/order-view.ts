import "server-only";
import { sql } from "./db";
import type { OrderStatus } from "./types";

export type OrderView = {
  id: string; order_number: string; status: OrderStatus; payment_method: "cod" | "razorpay"; payment_status: string;
  customer_name: string; customer_email: string; customer_phone: string;
  address_line1: string; address_line2: string; city: string; state: string; pincode: string;
  subtotal: number; shipping_fee: number; cod_fee: number; total: number; tracking_url: string; customer_note: string; internal_note: string;
  created_at: Date;
  items: { name: string; sku: string; size: string; color: string; image_url: string | null; unit_price: number; quantity: number; product_id: string | null }[];
  events: { status: string; note: string; actor: string; created_at: Date }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getOrder(id: string): Promise<OrderView | null> {
  if (!UUID.test(id)) return null;
  const [o] = await sql()`SELECT * FROM orders WHERE id = ${id}`;
  if (!o) return null;
  const [items, events] = await Promise.all([
    sql()`SELECT name, sku, size, color, image_url, unit_price, quantity, product_id FROM order_items WHERE order_id = ${id} ORDER BY name`,
    sql()`SELECT status, note, actor, created_at FROM order_events WHERE order_id = ${id} ORDER BY created_at`,
  ]);
  return { ...(o as unknown as OrderView), items: [...items] as OrderView["items"], events: [...events] as OrderView["events"] };
}

export function maskPhone(p: string) {
  return p.length >= 4 ? `••••••${p.slice(-4)}` : p;
}
