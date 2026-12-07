import { NextResponse } from "next/server";
import { notifyAdmin } from "@/lib/notify";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanEmail, cleanPhone, subscribe } from "@/lib/subscribers";

/** Footer sign-up for offers & updates. Submitting the form is the consent; the text next to it says so. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true }); // bot honeypot
  const email = body.email ? cleanEmail(body.email) : null;
  const phone = body.phone ? cleanPhone(body.phone) : null;
  if (body.email && !email) return NextResponse.json({ error: "Please enter a valid email.", field: "email" }, { status: 422 });
  if (body.phone && !phone) return NextResponse.json({ error: "Please enter a 10-digit mobile number.", field: "phone" }, { status: 422 });
  if (!email && !phone) return NextResponse.json({ error: "Enter your email or mobile number.", field: "email" }, { status: 422 });

  const ip = await clientIp();
  if (!(await rateLimit(`subscribe:${ip}`, 8, 600))) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  try {
    const r = await subscribe({ email, phone, emailOptIn: !!email, phoneOptIn: !!phone, source: "footer", ip });
    if (r?.created) await notifyAdmin({ kind: "subscriber", title: `New subscriber: ${email ?? phone}`, link: "/admin/subscribers", dedupeKey: `sub:${r.id}` });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[subscribe]", err);
    return NextResponse.json({ error: "Couldn't sign you up just now. Please try again." }, { status: 500 });
  }
}
