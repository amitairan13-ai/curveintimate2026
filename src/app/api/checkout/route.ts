import { after, NextResponse } from "next/server";
import { orderConfirmedNotifications } from "@/lib/order-notifications";
import { env, razorpayEnabled } from "@/lib/env";
import { sql } from "@/lib/db";
import { getCustomer, rememberCheckoutDetails } from "@/lib/customer-auth";
import { CheckoutError, placeOrder, releaseExpiredReservations } from "@/lib/orders";
import { createRazorpayOrder } from "@/lib/razorpay";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { checkoutSchema } from "@/lib/validation";
import { subscribe } from "@/lib/subscribers";

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = checkoutSchema.safeParse(json);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String((issue.path[0] === "customer" ? issue.path[1] : issue.path[0]) ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return NextResponse.json({ error: "Please check the highlighted fields.", fieldErrors }, { status: 422 });
  }
  const input = parsed.data;

  if (!(await rateLimit(`checkout:${await clientIp()}`, 15, 600))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }
  if (input.paymentMethod === "razorpay" && !razorpayEnabled()) {
    return NextResponse.json({ error: "Online payment is not available right now. Please choose cash on delivery." }, { status: 400 });
  }

  // Free stock held by abandoned online payments before checking availability.
  await releaseExpiredReservations().catch((e) => console.error("[checkout] release failed", e));

  try {
    const customer = await getCustomer();
    const order = await placeOrder(input, { customerId: customer?.id });
    if (input.marketing && !order.existing) {
      const ip = await clientIp();
      after(() => subscribe({ email: input.customer.email, phone: input.customer.phone, name: input.customer.name, emailOptIn: true, phoneOptIn: true, source: "checkout", customerId: customer?.id, ip })
        .catch((e) => console.error("[checkout] subscribe failed", e)));
    }
    if (customer && !order.existing) {
      // Best effort: fill in saved details the customer hasn't set yet. Never blocks the order.
      await rememberCheckoutDetails(customer, input.customer).catch((e) => console.error("[checkout] save details failed", e));
    }
    if (order.paymentMethod === "cod") {
      if (!order.existing) after(() => orderConfirmedNotifications(order.id));
      return NextResponse.json({ orderId: order.id, orderNumber: order.orderNumber, next: "confirmation" });
    }
    if (order.status !== "pending_payment") {
      return NextResponse.json({ orderId: order.id, orderNumber: order.orderNumber, next: "confirmation" });
    }
    let rzpId = order.razorpayOrderId;
    if (!rzpId) {
      const rzp = await createRazorpayOrder(order.total, order.orderNumber);
      await sql()`UPDATE orders SET razorpay_order_id = ${rzp.id} WHERE id = ${order.id} AND razorpay_order_id IS NULL`;
      const [row] = await sql()`SELECT razorpay_order_id FROM orders WHERE id = ${order.id}`;
      rzpId = row.razorpay_order_id;
    }
    const s = await getSettings();
    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      next: "pay",
      razorpay: {
        key: env.razorpayKeyId(),
        orderId: rzpId,
        amount: order.total,
        currency: "INR",
        name: s.brandName,
        prefill: { name: input.customer.name, email: input.customer.email, contact: input.customer.phone },
      },
    });
  } catch (err) {
    if (err instanceof CheckoutError) return NextResponse.json({ error: err.message, code: err.code }, { status: 409 });
    console.error("[checkout] failed", err);
    return NextResponse.json({ error: "Something went wrong placing your order. You have not been charged — please try again." }, { status: 500 });
  }
}
