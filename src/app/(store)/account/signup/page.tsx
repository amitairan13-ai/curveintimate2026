import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/account/forms";
import { getCustomer, safeNext } from "@/lib/customer-auth";

export const metadata: Metadata = { title: "Create account", robots: { index: false, follow: false } };

export default async function SignUpPage({ searchParams }: PageProps<"/account/signup">) {
  const next = safeNext((await searchParams).next);
  if (await getCustomer()) redirect(next);
  return (
    <div className="container-page max-w-md py-12 sm:py-16">
      <p className="eyebrow text-center">My account</p>
      <h1 className="mt-3 text-center font-serif text-4xl text-wine">Create your account</h1>
      <p className="mt-3 text-center text-sm text-muted">Track every order in one place and save your address for faster checkout.</p>
      <div className="mt-8 bg-white p-6 sm:p-8">
        <SignUpForm next={next} />
      </div>
      <p className="mt-6 text-center text-xs text-muted">Prefer not to? You can always check out as a guest.</p>
    </div>
  );
}
