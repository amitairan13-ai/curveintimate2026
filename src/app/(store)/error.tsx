"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="container-page py-24 text-center">
      <h1 className="font-serif text-4xl text-wine">Something went wrong on our side</h1>
      <p className="mt-4 text-muted">Your bag is safe. Please try again in a moment.</p>
      <div className="mt-8 flex justify-center gap-3"><button onClick={reset} className="btn-primary">Try again</button><Link href="/" className="btn-secondary">Home</Link></div>
      {error.digest && <p className="mt-6 text-xs text-muted">Reference: {error.digest}</p>}
    </div>
  );
}
