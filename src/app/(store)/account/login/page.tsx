import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/account/forms";
import { getCustomer, safeNext } from "@/lib/customer-auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: PageProps<"/account/login">) {
  const next = safeNext((await searchParams).next);
  if (await getCustomer()) redirect(next);
  return (
    <div className="container-page max-w-md py-12 sm:py-16">
      <p className="eyebrow text-center">My account</p>
      <h1 className="mt-3 text-center font-serif text-4xl text-wine">Welcome back</h1>
      <p className="mt-3 text-center text-sm text-muted">Sign in to see your orders and check out faster.</p>
      <div className="mt-8 bg-white p-6 sm:p-8">
        <SignInForm next={next} />
      </div>
      <p className="mt-6 text-center text-xs text-muted">Forgot your password? Message us from the Contact page and we&apos;ll help you reset it.</p>
    </div>
  );
}
