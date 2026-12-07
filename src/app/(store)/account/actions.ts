"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  AccountError,
  changeCustomerPassword,
  createCustomerSession,
  destroyCustomerSession,
  getCustomer,
  safeNext,
  signIn,
  signUp,
  updateProfile,
} from "@/lib/customer-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { setPreferences, subscribe } from "@/lib/subscribers";
import { fieldErrors, passwordSchema, profileSchema, signUpSchema } from "@/lib/validation";

export type FormState = { error?: string; errors?: Record<string, string>; ok?: string; values?: Record<string, string> };

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").slice(0, max);

export async function signInAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email", 160).trim().toLowerCase();
  const password = str(fd, "password", 200);
  const values = { email };
  if (!email || !password) return { error: "Please enter your email and password.", values };
  const ip = await clientIp();
  if (!(await rateLimit(`cust-login:${ip}`, 20, 900)) || !(await rateLimit(`cust-login:${email}`, 8, 900))) {
    return { error: "Too many attempts. Please try again in 15 minutes.", values };
  }
  let session;
  try {
    session = await signIn(email, password);
  } catch (err) {
    console.error("[account] sign in failed:", err);
    return { error: "We couldn't sign you in right now. Please try again in a moment.", values };
  }
  if (!session) return { error: "Incorrect email or password.", values };
  if (!(await startSession(session))) return { error: "We couldn't sign you in right now. Please try again in a moment.", values };
  redirect(safeNext(fd.get("next")));
}

export async function signUpAction(_: FormState, fd: FormData): Promise<FormState> {
  const raw = { name: str(fd, "name", 100), email: str(fd, "email", 160), phone: str(fd, "phone", 20), password: str(fd, "password", 200) };
  const values = { name: raw.name, email: raw.email, phone: raw.phone };
  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  if (!(await rateLimit(`cust-signup:${await clientIp()}`, 10, 3600))) {
    return { error: "Too many sign-ups from this connection. Please try again later.", values };
  }
  let session;
  try {
    session = await signUp(parsed.data);
    if (fd.get("marketing") === "on") {
      // Consent is optional and must never block the account being created.
      await subscribe({ email: parsed.data.email, phone: parsed.data.phone, name: parsed.data.name, emailOptIn: true, phoneOptIn: true, source: "signup", customerId: session.id, ip: await clientIp() })
        .catch((e) => console.error("[account] subscribe failed:", e));
    }
  } catch (err) {
    if (err instanceof AccountError) return { errors: { email: err.message }, values };
    console.error("[account] sign up failed:", err);
    return { error: "We couldn't create your account right now. Please try again in a moment.", values };
  }
  if (!(await startSession(session))) return { ok: "Your account was created. Please sign in.", values };
  redirect(safeNext(fd.get("next")));
}

/** Never let a cookie/config problem turn into an error page. */
async function startSession(s: { id: string; token_version: number }): Promise<boolean> {
  try {
    await createCustomerSession(s);
    return true;
  } catch (err) {
    console.error("[account] could not start session:", err);
    return false;
  }
}

export async function signOutAction() {
  await destroyCustomerSession().catch((err) => console.error("[account] sign out failed:", err));
  redirect("/");
}

export async function saveProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await getCustomer();
  if (!me) redirect("/account/login");
  const raw = Object.fromEntries(["name", "phone", "address1", "address2", "city", "state", "pincode"].map((k) => [k, str(fd, k, 200)]));
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  const { name, phone, ...address } = parsed.data;
  try {
    await updateProfile(me.id, { name, phone, address });
  } catch (err) {
    console.error("[account] save profile failed:", err);
    return { error: "Couldn't save right now. Please try again.", values: raw };
  }
  revalidatePath("/account");
  return { ok: "Saved. We'll fill these in for you at checkout." };
}

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await getCustomer();
  if (!me) redirect("/account/login");
  const current = str(fd, "current", 200);
  const next = passwordSchema.safeParse(str(fd, "next", 200));
  if (!next.success) return { errors: { next: next.error.issues[0].message } };
  if (!(await rateLimit(`cust-pw:${me.id}`, 8, 900))) return { error: "Too many attempts. Please try again in 15 minutes." };
  const ok = await changeCustomerPassword(me.id, current, next.data).catch((err) => {
    console.error("[account] change password failed:", err);
    return null;
  });
  if (ok === null) return { error: "Couldn't change your password right now. Please try again." };
  if (!ok) return { errors: { current: "Your current password is incorrect." } };
  return { ok: "Password changed. Other devices have been signed out." };
}

export async function savePreferencesAction(_: FormState, fd: FormData): Promise<FormState> {
  const c = await getCustomer();
  if (!c) return { error: "Please sign in again." };
  try {
    await setPreferences(c, { email: fd.get("pref_email") === "on", phone: fd.get("pref_phone") === "on" }, await clientIp());
    return { ok: "Your message preferences are saved." };
  } catch (err) {
    console.error("[account] preferences failed:", err);
    return { error: "Couldn't save just now. Please try again." };
  }
}
