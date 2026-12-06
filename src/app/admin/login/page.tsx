import { redirect } from "next/navigation";
import { createSession, getAdmin, login } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

async function doLogin(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").slice(0, 160);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();
  if (!(await rateLimit(`login:${ip}`, 10, 900)) || !(await rateLimit(`login:${email.toLowerCase()}`, 10, 900))) redirect("/admin/login?e=rate");
  const admin = await login(email, password);
  if (!admin) redirect("/admin/login?e=bad");
  await createSession(admin);
  redirect("/admin");
}

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await getAdmin()) redirect("/admin");
  const sp = await searchParams;
  const err = sp.e === "bad" ? "Incorrect email or password." : sp.e === "rate" ? "Too many attempts. Try again in 15 minutes." : null;
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form action={doLogin} className="card-admin w-full max-w-sm space-y-5">
        <div>
          <p className="font-serif text-3xl text-wine">Curve Intimate</p>
          <p className="mt-1 text-sm text-muted">Store admin</p>
        </div>
        <div><label htmlFor="email" className="field-label">Email</label><input id="email" name="email" type="email" required autoComplete="username" className="input" /></div>
        <div><label htmlFor="password" className="field-label">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <button className="btn-primary w-full">Log in</button>
      </form>
    </div>
  );
}
