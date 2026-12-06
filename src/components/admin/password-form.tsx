"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/app/admin/(panel)/actions";

export function PasswordForm() {
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card-admin max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await changePasswordAction(v); setMsg({ ok: r.ok, text: r.ok ? r.message! : r.error }); if (r.ok) setV({ current: "", next: "", confirm: "" }); }); }}>
      <h2 className="font-semibold">Change password</h2>
      <div><label className="field-label" htmlFor="cur">Current password</label><input id="cur" type="password" autoComplete="current-password" className="input" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} required /></div>
      <div><label className="field-label" htmlFor="nw">New password</label><input id="nw" type="password" autoComplete="new-password" minLength={10} className="input" value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} required /><p className="field-hint">At least 10 characters.</p></div>
      <div><label className="field-label" htmlFor="cf">Confirm new password</label><input id="cf" type="password" autoComplete="new-password" className="input" value={v.confirm} onChange={(e) => setV({ ...v, confirm: e.target.value })} required /></div>
      {msg && <p className={msg.ok ? "text-sm text-success" : "field-error"} role="status">{msg.text}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Update password"}</button>
    </form>
  );
}
