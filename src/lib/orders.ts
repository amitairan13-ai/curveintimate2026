import "server-only";
import { orderConfirmedNotifications, orderStatusNotifications } from "./order-notifications";
import { sql, type Tx } from "./db";
import { computeTotals } from "./cart-math";
import { getSettings } from "./settings";
import type { CartLineInput, CheckoutInput } from "./validation";
import type { OrderStatus } from "./types";

export class CheckoutError extends Error {
  constructor(message: string, public readonly code: "OUT_OF_STOCK" | "UNAVAILABLE" | "INVALID" | "COD_LIMIT" | "PAYMENT" = "INVALID") {
    super(message);
  }
}

export type QuoteLine = {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  sku: string;
  size: string;
  color: string;
  image: string | null;
  unitPrice: number;
  requested: number;
  available: number; // live stock
  quantity: number; // what can actually be bought (clamped)
  problem: null | "unavailable" | "out_of_stock" | "reduced";
};

/** Reads current price/stock for each cart line. Never trusts client prices. */
export async function quoteCart(lines: CartLineInput[], db: Tx | ReturnType<typeof sql> = sql()): Promise<QuoteLine[]> {
  const merged = new Map<string, number>();
  for (const l of lines) merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + l.quantity);
  const ids = [...merged.keys()];
  if (ids.length === 0) return [];
  const rows = await db`
    SELECT v.id, v.sku, v.size, v.color, v.stock, v.is_active, p.id AS product_id, p.slug, p.name, p.price, p.status,
      coalesce(
        (SELECT url FROM product_images i WHERE i.product_id = p.id AND lower(coalesce(i.color, '')) = lower(v.color) ORDER BY sort_order LIMIT 1),
        (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1)) AS image
    FROM product_variants v JOIN products p ON p.id = v.product_id
    WHERE v.id = ANY(${ids}::uuid[])`;
  const byId = new Map(rows.map((r) => [r.id as string, r]));
  return ids.map((id) => {
    const requested = merged.get(id)!;
    const r = byId.get(id);
    if (!r || !r.is_active || r.status !== "published") {
      return { variantId: id, productId: r?.product_id ?? "", slug: r?.slug ?? "", name: r?.name ?? "Item no longer available", sku: r?.sku ?? "", size: r?.size ?? "", color: r?.color ?? "", image: r?.image ?? null, unitPrice: r?.price ?? 0, requested, available: 0, quantity: 0, problem: "unavailable" as const };
    }
    const available = Number(r.stock);
    const quantity = Math.min(requested, available);
    return {
      variantId: id, productId: r.product_id, slug: r.slug, name: r.name, sku: r.sku, size: r.size, color: r.color, image: r.image,
      unitPrice: r.price, requested, available, quantity,
      problem: available <= 0 ? ("out_of_stock" as const) : quantity < requested ? ("reduced" as const) : null,
    };
  });
}

export type PlacedOrder = { id: string; orderNumber: string; total: number; paymentMethod: "cod" | "razorpay"; status: OrderStatus; razorpayOrderId: string | null; existing: boolean };

const RESERVATION_MINUTES = 30;

/**
 * Places an order atomically: validates prices server-side, decrements stock with a conditional
 * update (so two shoppers can never buy the last item twice), and is idempotent on idempotencyKey
 * (double-clicks and retries return the same order instead of creating duplicates).
 */
export async function placeOrder(input: Omit<CheckoutInput, "marketing">, opts: { customerId?: string | null } = {}): Promise<PlacedOrder> {
  const db = sql();
  const settings = await getSettings();

  const prior = await db`SELECT id, order_number, total, payment_method, status, razorpay_order_id FROM orders WHERE idempotency_key = ${input.idempotencyKey}`;
  if (prior[0]) return fromRow(prior[0], true);

  if (input.paymentMethod === "cod" && !settings.codEnabled) throw new CheckoutError("Cash on delivery is currently unavailable.", "PAYMENT");

  try {
    return await db.begin(async (tx) => {
      const quote = await quoteCart(input.items, tx);
      const bad = quote.find((l) => l.problem);
      if (bad) {
        throw new CheckoutError(
          bad.problem === "unavailable" ? `"${bad.name}" is no longer available. Please remove it from your bag.`
          : bad.problem === "out_of_stock" ? `"${bad.name}" (${bad.size}${bad.color ? ", " + bad.color : ""}) just sold out.`
          : `Only ${bad.available} left of "${bad.name}" (${bad.size}). Please update the quantity.`,
          bad.problem === "unavailable" ? "UNAVAILABLE" : "OUT_OF_STOCK",
        );
      }

      // Lock-free, race-safe stock reservation. Sorted to avoid deadlocks between concurrent orders.
      for (const line of [...quote].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
        const res = await tx`UPDATE product_variants SET stock = stock - ${line.quantity}
          WHERE id = ${line.variantId} AND stock >= ${line.quantity} RETURNING id`;
        if (res.length === 0) throw new CheckoutError(`"${line.name}" (${line.size}) just sold out.`, "OUT_OF_STOCK");
      }

      const subtotal = quote.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
      const totals = computeTotals(subtotal, settings, input.paymentMethod);
      if (input.paymentMethod === "cod" && settings.codMaxOrder > 0 && totals.total > settings.codMaxOrder) {
        throw new CheckoutError("Cash on delivery isn't available for orders this large. Please pay online.", "COD_LIMIT");
      }

      const [{ n }] = await tx`SELECT nextval('order_number_seq') AS n`;
      const orderNumber = `CI-${n}`;
      const status: OrderStatus = input.paymentMethod === "cod" ? "placed" : "pending_payment";
      const c = input.customer;
      const [order] = await tx`
        INSERT INTO orders (order_number, idempotency_key, status, payment_method, payment_status,
          customer_name, customer_email, customer_phone, address_line1, address_line2, city, state, pincode,
          subtotal, shipping_fee, cod_fee, total, customer_note, reserved_until, customer_id)
        VALUES (${orderNumber}, ${input.idempotencyKey}, ${status}, ${input.paymentMethod}, 'pending',
          ${c.name}, ${c.email}, ${c.phone}, ${c.address1}, ${c.address2}, ${c.city}, ${c.state}, ${c.pincode},
          ${totals.subtotal}, ${totals.shipping}, ${totals.cod}, ${totals.total}, ${c.note},
          ${status === "pending_payment" ? tx`now() + make_interval(mins => ${RESERVATION_MINUTES})` : null},
          ${opts.customerId ?? null})
        RETURNING id, order_number, total, payment_method, status, razorpay_order_id`;

      for (const l of quote) {
        await tx`INSERT INTO order_items (order_id, product_id, variant_id, name, sku, size, color, image_url, unit_price, quantity)
          VALUES (${order.id}, ${l.productId}, ${l.variantId}, ${l.name}, ${l.sku}, ${l.size}, ${l.color}, ${l.image}, ${l.unitPrice}, ${l.quantity})`;
      }
      await tx`INSERT INTO order_events (order_id, status, note, actor) VALUES (${order.id}, ${status},
        ${input.paymentMethod === "cod" ? "Order placed (cash on delivery)" : "Order created, awaiting online payment"}, 'customer')`;
      return fromRow(order, false);
    });
  } catch (err) {
    // Two identical submissions racing: the loser hits the unique idempotency key — return the winner.
    if (err && typeof err === "object" && "code" in err && err.code === "23505" && String((err as { constraint_name?: string }).constraint_name ?? "").includes("idempotency")) {
      const again = await db`SELECT id, order_number, total, payment_method, status, razorpay_order_id FROM orders WHERE idempotency_key = ${input.idempotencyKey}`;
      if (again[0]) return fromRow(again[0], true);
    }
    throw err;
  }
}

function fromRow(r: Record<string, unknown>, existing: boolean): PlacedOrder {
  return {
    id: String(r.id),
    orderNumber: String(r.order_number),
    total: Number(r.total),
    paymentMethod: r.payment_method as "cod" | "razorpay",
    status: r.status as OrderStatus,
    razorpayOrderId: (r.razorpay_order_id as string) ?? null,
    existing,
  };
}

async function restoreStock(tx: Tx, orderId: string) {
  // Only once per order: guarded by the stock_released flag.
  const flagged = await tx`UPDATE orders SET stock_released = true WHERE id = ${orderId} AND stock_released = false RETURNING id`;
  if (flagged.length === 0) return;
  await tx`UPDATE product_variants v SET stock = v.stock + oi.quantity
    FROM (SELECT variant_id, sum(quantity)::int AS quantity FROM order_items WHERE order_id = ${orderId} AND variant_id IS NOT NULL GROUP BY variant_id) oi
    WHERE v.id = oi.variant_id`;
}

/** Cancels unpaid online orders whose reservation expired and returns their stock. Idempotent. */
export async function releaseExpiredReservations(): Promise<number> {
  const db = sql();
  const expired = await db<{ id: string }[]>`SELECT id FROM orders WHERE status = 'pending_payment' AND reserved_until < now() LIMIT 200`;
  let released = 0;
  for (const { id } of expired) {
    await db.begin(async (tx) => {
      const locked = await tx`SELECT id FROM orders WHERE id = ${id} AND status = 'pending_payment' AND reserved_until < now() FOR UPDATE SKIP LOCKED`;
      if (!locked[0]) return;
      await restoreStock(tx, id);
      await tx`UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = now() WHERE id = ${id}`;
      await tx`INSERT INTO order_events (order_id, status, note) VALUES (${id}, 'cancelled', 'Payment not completed in time; items returned to stock')`;
      released++;
    });
  }
  return released;
}

/**
 * Marks an online order as paid. Idempotent (browser callback and webhook may both arrive).
 * If the reservation had already expired, it tries to re-reserve stock; if that fails, the
 * order is flagged 'payment_review' so the owner can refund — money is never silently lost.
 */
export async function markOrderPaid(razorpayOrderId: string, paymentId: string, source: string): Promise<{ orderNumber: string; status: OrderStatus } | null> {
  const r = await markOrderPaidTx(razorpayOrderId, paymentId, source);
  if (r) {
    // Confirmation email + team alert. Idempotent, so the browser callback and webhook can both call it.
    const [o] = await sql()`SELECT id FROM orders WHERE razorpay_order_id = ${razorpayOrderId}`;
    if (o) await orderConfirmedNotifications(o.id);
  }
  return r;
}

async function markOrderPaidTx(razorpayOrderId: string, paymentId: string, source: string): Promise<{ orderNumber: string; status: OrderStatus } | null> {
  return sql().begin(async (tx) => {
    const [o] = await tx`SELECT id, order_number, status, payment_status, stock_released FROM orders WHERE razorpay_order_id = ${razorpayOrderId} FOR UPDATE`;
    if (!o) return null;
    if (o.payment_status === "paid") return { orderNumber: o.order_number, status: o.status };

    let status: OrderStatus = "placed";
    let note = `Payment received (${source})`;
    if (o.status === "cancelled" && o.stock_released) {
      const items = await tx`SELECT variant_id, quantity FROM order_items WHERE order_id = ${o.id} AND variant_id IS NOT NULL ORDER BY variant_id`;
      let ok = true;
      for (const it of items) {
        const r = await tx`UPDATE product_variants SET stock = stock - ${it.quantity} WHERE id = ${it.variant_id} AND stock >= ${it.quantity} RETURNING id`;
        if (!r.length) { ok = false; break; }
      }
      if (ok) {
        await tx`UPDATE orders SET stock_released = false WHERE id = ${o.id}`;
        note = `Late payment received (${source}); stock re-reserved`;
      } else {
        // Throwing rolls back any partial re-reservation made above; handled in .catch below.
        throw new LatePaymentNoStock(o.id);
      }
    } else if (o.status !== "pending_payment") {
      status = o.status;
    }
    await tx`UPDATE orders SET payment_status = 'paid', razorpay_payment_id = ${paymentId}, status = ${status}, reserved_until = NULL, updated_at = now() WHERE id = ${o.id}`;
    await tx`INSERT INTO order_events (order_id, status, note) VALUES (${o.id}, ${status}, ${note})`;
    return { orderNumber: o.order_number, status };
  }).catch(async (err) => {
    if (err instanceof LatePaymentNoStock) {
      const [o] = await sql()`UPDATE orders SET payment_status = 'paid', razorpay_payment_id = ${paymentId}, status = 'payment_review', updated_at = now()
        WHERE id = ${err.orderId} RETURNING order_number`;
      await sql()`INSERT INTO order_events (order_id, status, note) VALUES (${err.orderId}, 'payment_review', 'Payment arrived after reservation expired and stock is gone — refund or fulfil manually')`;
      return { orderNumber: o.order_number, status: "payment_review" as OrderStatus };
    }
    throw err;
  });
}

class LatePaymentNoStock extends Error {
  constructor(public orderId: string) { super("late payment, no stock"); }
}

const RELEASES_STOCK: OrderStatus[] = ["cancelled", "returned"];

/** Thrown when an owner reopens a cancelled/returned order but the items have since sold out. */
export class ReopenStockError extends Error {}

/**
 * Admin status change. Cancelling/returning puts items back in stock exactly once; moving the
 * order back to an active status takes them out of stock again (or refuses if they've sold out),
 * so stock can never be counted twice.
 */
export async function updateOrderStatus(orderId: string, status: OrderStatus, actor: string, opts: { note?: string; trackingUrl?: string; paymentStatus?: "pending" | "paid" | "failed" | "refunded" } = {}) {
  let previous = "";
  await sql().begin(async (tx) => {
    const [o] = await tx`SELECT id, status, stock_released FROM orders WHERE id = ${orderId} FOR UPDATE`;
    if (!o) throw new Error("Order not found");
    previous = o.status;
    if (RELEASES_STOCK.includes(status)) {
      await restoreStock(tx, orderId);
    } else if (o.stock_released) {
      const items = await tx`SELECT variant_id, quantity, name, size FROM order_items
        WHERE order_id = ${orderId} AND variant_id IS NOT NULL ORDER BY variant_id`;
      for (const it of items) {
        const r = await tx`UPDATE product_variants SET stock = stock - ${it.quantity}
          WHERE id = ${it.variant_id} AND stock >= ${it.quantity} RETURNING id`;
        if (!r.length) {
          throw new ReopenStockError(`Can't reopen this order: "${it.name}" (${it.size}) no longer has ${it.quantity} in stock. Add stock to the product first.`);
        }
      }
      await tx`UPDATE orders SET stock_released = false WHERE id = ${orderId}`;
    }
    await tx`UPDATE orders SET status = ${status}, updated_at = now(), reserved_until = NULL
      ${opts.trackingUrl !== undefined ? tx`, tracking_url = ${opts.trackingUrl}` : tx``}
      ${opts.paymentStatus ? tx`, payment_status = ${opts.paymentStatus}` : tx``}
      WHERE id = ${orderId}`;
    if (o.status !== status || opts.note) {
      await tx`INSERT INTO order_events (order_id, status, note, actor) VALUES (${orderId}, ${status}, ${opts.note ?? ""}, ${actor})`;
    }
  });
  // Shipped / delivered emails and the feedback request. Never throws.
  if (previous !== status) await orderStatusNotifications(orderId, status);
}
