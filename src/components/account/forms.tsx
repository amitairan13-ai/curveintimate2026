"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  changePasswordAction,
  savePreferencesAction,
  saveProfileAction,
  signInAction,
  signUpAction,
  type FormState,
} from "@/app/(store)/account/actions";

function Submit({ children, className = "btn-primary w-full" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {pending ? "Please wait…" : children}
    </button>
  );
}

function Field({
  name, label, type = "text", state, defaultValue, autoComplete, required, hint, inputMode, maxLength,
}: {
  name: string; label: string; type?: string; state: FormState; defaultValue?: string; autoComplete?: string;
  required?: boolean; hint?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]; maxLength?: number;
}) {
  const err = state.errors?.[name];
  const id = `f-${name}`;
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <input
        id={id} name={name} type={type} required={required} autoComplete={autoComplete} inputMode={inputMode} maxLength={maxLength}
        defaultValue={state.values?.[name] ?? defaultValue ?? ""} className="input"
        aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-err` : hint ? `${id}-hint` : undefined}
      />
      {err ? <p id={`${id}-err`} className="field-error" role="alert">{err}</p> : hint ? <p id={`${id}-hint`} className="field-hint">{hint}</p> : null}
    </div>
  );
}

function PasswordField({ name, label, state, autoComplete, hint }: { name: string; label: string; state: FormState; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  const err = state.errors?.[name];
  const id = `f-${name}`;
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="field-label">{label}</label>
        <button type="button" onClick={() => setShow((s) => !s)} className="mb-1.5 text-xs text-muted underline underline-offset-2" aria-controls={id}>
          {show ? "Hide" : "Show"}
        </button>
      </div>
      <input id={id} name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} maxLength={200} className="input"
        aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-err` : hint ? `${id}-hint` : undefined} />
      {err ? <p id={`${id}-err`} className="field-error" role="alert">{err}</p> : hint ? <p id={`${id}-hint`} className="field-hint">{hint}</p> : null}
    </div>
  );
}

const FormError = ({ state }: { state: FormState }) =>
  state.error ? <p className="rounded-sm bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{state.error}</p> : null;
const FormOk = ({ state }: { state: FormState }) =>
  state.ok ? <p className="rounded-sm bg-sand px-3 py-2 text-sm text-ink" role="status">{state.ok}</p> : null;

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signInAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <Field name="email" label="Email" type="email" state={state} autoComplete="email" required inputMode="email" maxLength={160} />
      <PasswordField name="password" label="Password" state={state} autoComplete="current-password" />
      <FormError state={state} />
      <Submit>Sign in</Submit>
      <p className="text-center text-sm text-muted">
        New here? <Link href={`/account/signup${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-plum underline underline-offset-2">Create an account</Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action] = useActionState(signUpAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <Field name="name" label="Full name" state={state} autoComplete="name" required maxLength={100} />
      <Field name="email" label="Email" type="email" state={state} autoComplete="email" required inputMode="email" maxLength={160} />
      <Field name="phone" label="Mobile number (optional)" type="tel" state={state} autoComplete="tel-national" inputMode="numeric" maxLength={16} hint="For delivery updates. 10-digit Indian mobile." />
      <PasswordField name="password" label="Password" state={state} autoComplete="new-password" hint="At least 8 characters." />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="marketing" className="mt-0.5 size-4 accent-plum" />
        <span>Send me offers, new arrivals and updates by email, SMS or WhatsApp. <span className="text-muted">Unsubscribe anytime.</span></span>
      </label>
      <FormError state={state} />
      <FormOk state={state} />
      <Submit>Create account</Submit>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link href={`/account/login${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-plum underline underline-offset-2">Sign in</Link>
      </p>
    </form>
  );
}

export function ProfileForm({ initial, states }: { initial: Record<string, string>; states: string[] }) {
  const [state, action] = useActionState(saveProfileAction, {});
  const v = (k: string) => state.values?.[k] ?? initial[k] ?? "";
  return (
    <form action={action} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Full name" state={state} defaultValue={initial.name} autoComplete="name" required maxLength={100} />
        <Field name="phone" label="Mobile number" type="tel" state={state} defaultValue={initial.phone} autoComplete="tel-national" inputMode="numeric" maxLength={16} />
      </div>
      <Field name="address1" label="House / flat, street" state={state} defaultValue={initial.address1} autoComplete="address-line1" maxLength={200} />
      <Field name="address2" label="Area, landmark (optional)" state={state} defaultValue={initial.address2} autoComplete="address-line2" maxLength={200} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field name="city" label="City" state={state} defaultValue={initial.city} autoComplete="address-level2" maxLength={80} />
        <div>
          <label htmlFor="f-state" className="field-label">State</label>
          <select id="f-state" name="state" defaultValue={v("state")} className="input" autoComplete="address-level1" aria-invalid={state.errors?.state ? true : undefined}>
            <option value="">Choose…</option>
            {states.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {state.errors?.state && <p className="field-error" role="alert">{state.errors.state}</p>}
        </div>
        <Field name="pincode" label="PIN code" state={state} defaultValue={initial.pincode} autoComplete="postal-code" inputMode="numeric" maxLength={6} />
      </div>
      <FormError state={state} />
      <FormOk state={state} />
      <Submit className="btn-primary">Save details</Submit>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <PasswordField name="current" label="Current password" state={state} autoComplete="current-password" />
      <PasswordField name="next" label="New password" state={state} autoComplete="new-password" hint="At least 8 characters." />
      <FormError state={state} />
      <FormOk state={state} />
      <Submit className="btn-secondary">Change password</Submit>
    </form>
  );
}

export function PreferencesForm({ email, phone, hasPhone }: { email: boolean; phone: boolean; hasPhone: boolean }) {
  const [state, action] = useActionState(savePreferencesAction, {});
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="pref_email" defaultChecked={email} className="mt-0.5 size-4 accent-plum" />
        <span>Offers &amp; updates by <b>email</b></span></label>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="pref_phone" defaultChecked={phone} disabled={!hasPhone} className="mt-0.5 size-4 accent-plum" />
        <span>Offers &amp; updates by <b>SMS / WhatsApp</b>{!hasPhone && <span className="block text-xs text-muted">Add your mobile number above first.</span>}</span></label>
      <p className="text-xs text-muted">Order updates (confirmation, shipping, delivery) are always sent.</p>
      <FormError state={state} />
      <FormOk state={state} />
      <Submit className="btn-secondary">Save preferences</Submit>
    </form>
  );
}
