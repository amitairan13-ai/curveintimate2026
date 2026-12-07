import { redirect } from "next/navigation";
import { createSession, getAdmin, login } from "@/lib/auth";
import { BrandLogo } from "@/components/brand";
import { clientIp, rateLimit } from "@/lib/rate-limit";

async function doLogin(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").slice(0, 160);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();
  if (!(await rateLimit(`login:${ip}`, 10, 900)) || !(await rateLimit(`login:${email.toLowerCase()}`, 10, 900))) redirect("/admin/login?e=rate");
  let result;
  try {
    result = await login(email, password);
  } catch (err) {
    console.error("[admin login] failed:", err);
    redirect("/admin/login?e=down");
  }
  if (!result.ok) redirect(`/admin/login?e=${result.reason}`);
  try {
    await createSession(result.admin);
  } catch (err) {
    console.error("[admin login] session failed:", err);
    redirect("/admin/login?e=down");
  }
  redirect("/admin");
}

const ERRORS: Record<string, string> = {
  bad: "Incorrect email or password.",
  rate: "Too many attempts. Try again in 15 minutes.",
  down: "The store couldn't sign you in just now. Please try again in a minute. If it keeps happening, open /api/health on your site to see what's wrong.",
  not_configured: "Owner login isn't set up yet. In Vercel → your project → Settings → Environment Variables, add ADMIN_EMAIL and ADMIN_PASSWORD (tick Production), then go to Deployments → ⋯ → Redeploy.",
  email_mismatch: "This email doesn't match ADMIN_EMAIL in Vercel. Use exactly the email saved there. If you changed it in Vercel, Redeploy first.",
  password_mismatch: "The email is right, but the password doesn't match ADMIN_PASSWORD in Vercel. It's case-sensitive. If you changed it in Vercel, Redeploy first.",
};

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await getAdmin()) redirect("/admin");
  const sp = await searchParams;
  const err = typeof sp.e === "string" ? ERRORS[sp.e] ?? null : null;
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form action={doLogin} className="card-admin w-full max-w-sm space-y-5">
        <div>
          <div className="-mx-5 -mt-5 mb-5 flex justify-center rounded-t-md sm:-mx-6 sm:-mt-6 bg-wine py-6"><BrandLogo height={110} alt="Curve Intimate" /></div>
          <p className="font-serif text-2xl text-wine">Owner login</p>
          <p className="mt-1 text-sm text-muted">Owner dashboard: use the ADMIN_EMAIL and ADMIN_PASSWORD saved in Vercel.</p>
        </div>
        <div><label htmlFor="email" className="field-label">Email</label><input id="email" name="email" type="email" required autoComplete="username" className="input" /></div>
        <div><label htmlFor="password" className="field-label">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <button className="btn-primary w-full">Log in</button>
      </form>
    </div>
  );
}
