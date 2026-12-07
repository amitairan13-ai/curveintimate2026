"use client";

import { useState, useTransition } from "react";
import { addStaffAction, removeStaffAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";

export function AddStaffForm() {
  const [v, setV] = useState({ name: "", email: "", password: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card-admin space-y-4" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await addStaffAction(v);
        setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error });
        if (r.ok) setV({ name: "", email: "", password: "" });
      });
    }}>
      <h2 className="font-semibold">Add a team member</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="tm-name" className="field-label">Name</label><input id="tm-name" className="input" maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div><label htmlFor="tm-email" className="field-label">Email</label><input id="tm-email" type="email" required maxLength={160} autoComplete="off" className="input" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></div>
      </div>
      <div>
        <label htmlFor="tm-pw" className="field-label">Temporary password</label>
        <div className="flex gap-2">
          <input id="tm-pw" required minLength={10} maxLength={200} autoComplete="new-password" className="input font-mono" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
          <button type="button" className="btn-secondary shrink-0" onClick={() => {
            const a = new Uint8Array(12); crypto.getRandomValues(a);
            setV({ ...v, password: Array.from(a, (b) => "abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 54]).join("") });
          }}>Generate</button>
        </div>
        <p className="field-hint">At least 10 characters. They can change it after signing in.</p>
      </div>
      {msg && <p className={msg.ok ? "text-sm text-success" : "field-error"} role="status">{msg.text}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "Adding…" : "Create login"}</button>
    </form>
  );
}

export function RemoveStaffButton({ id, email }: { id: string; email: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} className="text-sm text-danger underline" onClick={() => {
      if (!confirm(`Remove ${email}? They will be signed out immediately.`)) return;
      start(async () => { const r = await removeStaffAction(id); toast(r.ok ? r.message! : r.error, r.ok ? "success" : "error"); });
    }}>{pending ? "Removing…" : "Remove"}</button>
  );
}
