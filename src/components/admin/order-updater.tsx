"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateOrderAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import { ORDER_STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/types";

type Props = { order: { id: string; status: OrderStatus; paymentStatus: "pending" | "paid" | "failed" | "refunded"; trackingUrl: string; internalNote: string; paymentMethod: string } };

export function OrderUpdater({ order }: Props) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [payment, setPayment] = useState(order.paymentStatus);
  const [tracking, setTracking] = useState(order.trackingUrl);
  const [note, setNote] = useState("");
  const [internal, setInternal] = useState(order.internalNote);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const restocks = (status === "cancelled" || status === "returned") && status !== order.status;

  function save() {
    setError(null);
    start(async () => {
      const r = await updateOrderAction({ id: order.id, status, note, trackingUrl: tracking, paymentStatus: payment, internalNote: internal });
      if (!r.ok) { setError(r.error); return; }
      toast(r.message ?? "Saved", "success");
      setNote("");
      router.refresh();
    });
  }

  return (
    <section className="card-admin space-y-4">
      <h2 className="font-semibold">Update order</h2>
      <div>
        <label htmlFor="st" className="field-label">Status</label>
        <select id="st" className="input" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
          {ORDER_STATUSES.filter((s) => s !== "pending_payment" || order.status === "pending_payment").map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {restocks && <p className="field-hint text-plum">Items in this order will be added back to stock.</p>}
      </div>
      <div>
        <label htmlFor="ps" className="field-label">Payment</label>
        <select id="ps" className="input" value={payment} onChange={(e) => setPayment(e.target.value as Props["order"]["paymentStatus"])}>
          <option value="pending">Pending{order.paymentMethod === "cod" ? " (collect on delivery)" : ""}</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="refunded">Refunded</option>
        </select>
      </div>
      <div><label htmlFor="tr" className="field-label">Courier tracking link</label><input id="tr" className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="https://…" maxLength={500} /><p className="field-hint">Shown to the customer on their order page.</p></div>
      <div><label htmlFor="nt" className="field-label">Timeline note <span className="font-normal text-muted">(optional)</span></label><input id="nt" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Shipped via Delhivery" maxLength={500} /></div>
      <div><label htmlFor="in" className="field-label">Private note</label><textarea id="in" className="input" rows={2} value={internal} onChange={(e) => setInternal(e.target.value)} maxLength={2000} /></div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button disabled={pending} onClick={() => { if (!restocks || confirm("Cancel/return this order and put items back in stock?")) save(); }} className="btn-primary w-full">{pending ? "Saving…" : "Save changes"}</button>
    </section>
  );
}
