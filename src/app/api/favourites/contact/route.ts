import { NextResponse } from "next/server";
import { attachContact, VISITOR_RE } from "@/lib/favourites";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanEmail, cleanPhone, subscribe } from "@/lib/subscribers";

/** A guest who saved favourites shares their name and phone/email so the team can help them. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (typeof b.website === "string" && b.website) return NextResponse.json({ ok: true }); // honeypot
  const visitorId = typeof b.visitorId === "string" ? b.visitorId : "";
  if (!VISITOR_RE.test(visitorId)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 100) : "";
  const email = b.email ? cleanEmail(b.email) : null;
  const phone = b.phone ? cleanPhone(b.phone) : null;
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name.", field: "name" }, { status: 422 });
  if (b.phone && !phone) return NextResponse.json({ error: "Please enter a 10-digit mobile number.", field: "phone" }, { status: 422 });
  if (b.email && !email) return NextResponse.json({ error: "Please enter a valid email.", field: "email" }, { status: 422 });
  if (!email && !phone) return NextResponse.json({ error: "Please enter your mobile number or email.", field: "phone" }, { status: 422 });
  const ip = await clientIp();
  if (!(await rateLimit(`fav-contact:${ip}`, 6, 600))) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  try {
    await attachContact(visitorId, { name, email: email ?? "", phone: phone ?? "" });
    if (b.consent === true) await subscribe({ email, phone, name, emailOptIn: !!email, phoneOptIn: !!phone, source: "favourite", ip });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[favourites/contact]", err);
    return NextResponse.json({ error: "Couldn't save just now. Please try again." }, { status: 500 });
  }
}
