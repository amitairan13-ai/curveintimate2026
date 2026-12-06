"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteProductAction, duplicateProductAction, setProductStatusAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";

export function ProductRowActions({ id, slug, status }: { id: string; slug: string; status: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string } | void>) =>
    start(async () => {
      try {
        const r = await fn();
        if (r) toast(r.ok ? r.message ?? "Done" : r.error ?? "Failed", r.ok ? "success" : "error");
        router.refresh();
      } catch (e) {
        if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
        toast("Something went wrong. Please try again.", "error");
      }
    });
  return (
    <div className={`flex items-center justify-end gap-1 text-xs ${pending ? "opacity-50" : ""}`}>
      <Link href={`/admin/products/${id}`} className="rounded px-2 py-1.5 hover:bg-sand">Edit</Link>
      {status === "published" ? (
        <>
          <a href={`/p/${slug}`} target="_blank" rel="noopener" className="rounded px-2 py-1.5 hover:bg-sand">View ↗</a>
          <button disabled={pending} onClick={() => run(() => setProductStatusAction(id, "draft"))} className="rounded px-2 py-1.5 hover:bg-sand">Unpublish</button>
        </>
      ) : (
        <button disabled={pending} onClick={() => run(() => setProductStatusAction(id, "published"))} className="rounded px-2 py-1.5 text-emerald-800 hover:bg-sand">Publish</button>
      )}
      <button disabled={pending} onClick={() => run(() => duplicateProductAction(id))} className="rounded px-2 py-1.5 hover:bg-sand">Duplicate</button>
      <button disabled={pending} onClick={() => { if (confirm("Delete this product? This cannot be undone.")) run(() => deleteProductAction(id)); }} className="rounded px-2 py-1.5 text-danger hover:bg-sand">Delete</button>
    </div>
  );
}
