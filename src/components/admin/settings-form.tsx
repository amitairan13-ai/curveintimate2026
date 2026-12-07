"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import type { SiteSettings } from "@/lib/settings";
import { uploadImage } from "./upload";

type TextKey = { [K in keyof SiteSettings]: SiteSettings[K] extends string ? K : never }[keyof SiteSettings];
type MoneyKey = "shippingFee" | "freeShippingThreshold" | "codFee" | "codMaxOrder";

export type SystemStatus = { email: boolean; emailFrom: string; gaFromEnv: boolean; cronSecret: boolean; outboxPending: number; outboxFailed: number };

export function SettingsForm({ initial, razorpay, storage, status }: { initial: SiteSettings; razorpay: boolean; storage: string; status: SystemStatus }) {
  const [s, setS] = useState(initial);
  const [money, setMoney] = useState<Record<MoneyKey, string>>({
    shippingFee: String(initial.shippingFee / 100), freeShippingThreshold: String(initial.freeShippingThreshold / 100),
    codFee: String(initial.codFee / 100), codMaxOrder: String(initial.codMaxOrder / 100),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const text = (k: TextKey, label: string, opts: { hint?: string; multiline?: boolean; max?: number; placeholder?: string } = {}) => (
    <div>
      <label htmlFor={k} className="field-label">{label}</label>
      {opts.multiline
        ? <textarea id={k} rows={3} className="input" value={s[k]} maxLength={opts.max} placeholder={opts.placeholder} onChange={(e) => setS({ ...s, [k]: e.target.value })} />
        : <input id={k} className="input" value={s[k]} maxLength={opts.max} placeholder={opts.placeholder} onChange={(e) => setS({ ...s, [k]: e.target.value })} aria-invalid={!!errors[k]} />}
      {errors[k] ? <p className="field-error">{errors[k]}</p> : opts.hint && <p className="field-hint">{opts.hint}</p>}
    </div>
  );
  const rupee = (k: MoneyKey, label: string, hint?: string) => (
    <div>
      <label htmlFor={k} className="field-label">{label} (₹)</label>
      <input id={k} inputMode="decimal" className="input" value={money[k]} onChange={(e) => setMoney({ ...money, [k]: e.target.value.replace(/[^\d.]/g, "") })} aria-invalid={!!errors[k]} />
      {errors[k] ? <p className="field-error">{errors[k]}</p> : hint && <p className="field-hint">{hint}</p>}
    </div>
  );

  function save() {
    const toP = (v: string) => Math.round((Number(v) || 0) * 100);
    const payload = { ...s, shippingFee: toP(money.shippingFee), freeShippingThreshold: toP(money.freeShippingThreshold), codFee: toP(money.codFee), codMaxOrder: toP(money.codMaxOrder) };
    start(async () => {
      const r = await saveSettingsAction(payload);
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast(r.error, "error"); return; }
      setErrors({});
      toast(r.message ?? "Saved", "success");
    });
  }

  return (
    <div className="space-y-6 pb-24">
      <h1 className="font-serif text-4xl text-wine">Settings</h1>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Brand &amp; announcement</h2>
          {text("brandName", "Store name", { max: 60 })}
          {text("tagline", "Tagline (footer)", { max: 160 })}
          {text("announcement", "Announcement bar", { max: 160, hint: "Shown at the very top of every page. Leave empty to hide." })}
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Homepage hero</h2>
          <div>
            <p className="field-label">Hero image</p>
            <div className="flex items-center gap-4">
              <span className="relative h-28 w-24 overflow-hidden bg-sand">{s.heroImage && <Image src={s.heroImage} alt="" fill sizes="96px" className="object-cover" />}</span>
              <button type="button" disabled={uploading} className="btn-secondary" onClick={() => file.current?.click()}>{uploading ? "Uploading…" : s.heroImage ? "Replace" : "Upload"}</button>
              {s.heroImage && <button type="button" className="text-sm text-danger underline" onClick={() => setS({ ...s, heroImage: "" })}>Remove</button>}
              <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
                setUploading(true);
                try { const up = await uploadImage(f); setS((x) => ({ ...x, heroImage: up.url })); } catch (err) { toast((err as Error).message, "error"); } finally { setUploading(false); }
              }} />
            </div>
          </div>
          {text("heroEyebrow", "Small label above headline", { max: 80 })}
          {text("heroTitle", "Headline", { max: 120 })}
          {text("heroSubtitle", "Sub-headline", { max: 240, multiline: true })}
          <div className="grid grid-cols-2 gap-4">{text("heroCtaLabel", "Button text", { max: 40 })}{text("heroCtaHref", "Button link", { max: 200, placeholder: "/shop" })}</div>
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Shipping &amp; payment</h2>
          <div className="grid grid-cols-2 gap-4">
            {rupee("shippingFee", "Shipping fee")}
            {rupee("freeShippingThreshold", "Free shipping above", "0 = never free")}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-plum" checked={s.codEnabled} onChange={(e) => setS({ ...s, codEnabled: e.target.checked })} /> Offer cash on delivery</label>
          {s.codEnabled && <div className="grid grid-cols-2 gap-4">{rupee("codFee", "COD fee")}{rupee("codMaxOrder", "COD max order", "0 = no limit")}</div>}
          <p className={`rounded p-3 text-sm ${razorpay ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
            Online payments (Razorpay): <b>{razorpay ? "connected" : "not connected"}</b>{!razorpay && " — add your Razorpay keys in the hosting settings to accept UPI/cards. Until then only COD is offered."}
          </p>
          <div className="grid grid-cols-2 gap-4">{text("dispatchDays", "Dispatch time", { max: 60 })}{text("deliveryDays", "Delivery time", { max: 60 })}</div>
          {text("returnsSummary", "Returns summary (product pages)", { max: 300, multiline: true })}
          <div>
            <label htmlFor="low" className="field-label">Low-stock alert at</label>
            <input id="low" type="number" min={0} max={1000} className="input w-28" value={s.lowStockThreshold} onChange={(e) => setS({ ...s, lowStockThreshold: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })} />
            <p className="field-hint">Shoppers see “Only N left” at or below this number.</p>
          </div>
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Contact details</h2>
          {text("contactEmail", "Email", { max: 120 })}
          {text("contactPhone", "Phone", { max: 30 })}
          {text("whatsapp", "WhatsApp number", { max: 30, hint: "With country code, e.g. 919876543210" })}
          {text("instagram", "Instagram link", { max: 200, placeholder: "https://instagram.com/…" })}
          {text("businessAddress", "Business address", { max: 300, multiline: true })}
          <p className="text-xs text-muted">Photo storage: {storage === "supabase" ? "cloud (Supabase)" : "local disk"}</p>
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Google Analytics</h2>
          {text("gaMeasurementId", "GA4 Measurement ID", { max: 20, placeholder: "G-XXXXXXXXXX", hint: status.gaFromEnv && !s.gaMeasurementId ? "Using the ID set in your hosting settings. Enter one here to override it." : "Google Analytics → Admin → Data streams → your website → Measurement ID. Visitors are asked for consent before tracking starts." })}
          <p className="text-xs leading-5 text-muted">Tracked: page views, product views, add to bag, favourites, checkout started, purchases (with order value), sign-ups and leads.</p>
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Team alerts &amp; customer feedback</h2>
          {text("teamEmails", "Team emails for alerts", { max: 500, multiline: true, placeholder: "you@example.com, ops@example.com", hint: "Separate with commas. They get emails for new orders, interested shoppers, low ratings and sign-ups. Empty = the owner account's email." })}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-plum" checked={s.notifyFavourites} onChange={(e) => setS({ ...s, notifyFavourites: e.target.checked })} /> Alert the team when shoppers save products to favourites</label>
          <div>
            <label htmlFor="fbd" className="field-label">Send feedback request</label>
            <div className="flex items-center gap-2 text-sm">
              <input id="fbd" type="number" min={0} max={14} className="input w-24" value={s.feedbackDelayDays} onChange={(e) => setS({ ...s, feedbackDelayDays: Math.min(14, Math.max(0, Math.trunc(Number(e.target.value) || 0))) })} />
              day(s) after an order is marked Delivered
            </div>
            <p className="field-hint">By email automatically. The order page also has a one-tap WhatsApp button.</p>
          </div>
        </section>
        <section className="card-admin space-y-4">
          <h2 className="font-semibold">Business &amp; legal (shown in footer)</h2>
          <p className="text-xs leading-5 text-muted">Indian e-commerce rules require your legal name, address and a grievance officer to be visible on the website.</p>
          {text("legalName", "Registered business name", { max: 120, placeholder: "e.g. Curve Intimate Pvt Ltd / proprietor name" })}
          {text("gstin", "GSTIN", { max: 15, placeholder: "Optional until registered" })}
          <div className="grid gap-4 sm:grid-cols-3">
            {text("grievanceName", "Grievance officer", { max: 80 })}
            {text("grievanceEmail", "Their email", { max: 120 })}
            {text("grievancePhone", "Their phone", { max: 30 })}
          </div>
        </section>
        <section className="card-admin space-y-3 text-sm">
          <h2 className="font-semibold">System status</h2>
          <StatusRow ok={status.email} label="Emails to customers & team" detail={status.email ? `Sending from ${status.emailFrom}` : "Not connected — add RESEND_API_KEY and EMAIL_FROM in hosting settings. Emails are kept in a queue for 14 days and sent once connected."} />
          <StatusRow ok={!!s.gaMeasurementId || status.gaFromEnv} label="Google Analytics" detail={s.gaMeasurementId || status.gaFromEnv ? "On (after visitor consent)" : "Add your Measurement ID above"} />
          <StatusRow ok={razorpay} label="Online payments" detail={razorpay ? "Razorpay connected" : "COD only"} />
          <StatusRow ok={status.cronSecret} label="Daily maintenance job" detail={status.cronSecret ? "Secured with CRON_SECRET" : "Runs daily; add CRON_SECRET in hosting settings for extra security"} warnOnly />
          {(status.outboxPending > 0 || status.outboxFailed > 0) && <p className="text-xs text-muted">Email queue: {status.outboxPending} waiting · {status.outboxFailed} failed</p>}
        </section>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:left-[230px]">
        <div className="flex justify-end px-4 py-3 sm:px-8"><button disabled={pending || uploading} onClick={save} className="btn-primary">{pending ? "Saving…" : "Save settings"}</button></div>
      </div>
    </div>
  );
}

function StatusRow({ ok, label, detail, warnOnly }: { ok: boolean; label: string; detail: string; warnOnly?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${ok ? "bg-emerald-500" : warnOnly ? "bg-amber-400" : "bg-red-500"}`} />
      <p><b>{label}:</b> <span className="text-muted">{ok ? "" : "⚠ "}{detail}</span></p>
    </div>
  );
}
