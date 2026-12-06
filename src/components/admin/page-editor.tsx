"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePageAction, savePageAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import { RichText } from "@/components/store/rich-text";
import { slugify } from "@/lib/slug";

export function PageEditor({ initial, isNew }: { initial: { slug: string; title: string; body: string }; isNew: boolean }) {
  const [p, setP] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const save = () => start(async () => {
    const slug = isNew ? slugify(p.slug || p.title) : p.slug;
    const r = await savePageAction({ ...p, slug });
    if (!r.ok) { setError(r.error); return; }
    toast(r.message ?? "Saved", "success");
    if (isNew) router.replace(`/admin/pages/${slug}`); else router.refresh();
  });

  return (
    <div className="space-y-6">
      <div><Link href="/admin/pages" className="text-sm text-muted hover:text-ink">← Pages</Link><h1 className="mt-1 font-serif text-4xl text-wine">{isNew ? "New page" : p.title}</h1></div>
      <div className="card-admin space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="field-label" htmlFor="pt">Title</label><input id="pt" className="input" value={p.title} maxLength={120} onChange={(e) => setP({ ...p, title: e.target.value })} /></div>
          <div><label className="field-label" htmlFor="ps">Web address</label>
            <div className="flex items-center gap-1 text-sm"><span className="text-muted">/pages/</span><input id="ps" className="input" value={p.slug} disabled={!isNew} maxLength={60} onChange={(e) => setP({ ...p, slug: e.target.value.toLowerCase() })} placeholder={slugify(p.title)} /></div></div>
        </div>
        <div className="flex gap-1 text-sm"><button type="button" onClick={() => setPreview(false)} className={`rounded px-3 py-1.5 ${!preview ? "bg-ink text-white" : "hover:bg-sand"}`}>Write</button><button type="button" onClick={() => setPreview(true)} className={`rounded px-3 py-1.5 ${preview ? "bg-ink text-white" : "hover:bg-sand"}`}>Preview</button></div>
        {preview ? <div className="min-h-[300px] rounded border border-line p-5"><RichText text={p.body} /></div> : (
          <>
            <textarea className="input min-h-[360px] font-mono !text-sm" value={p.body} maxLength={50000} onChange={(e) => setP({ ...p, body: e.target.value })} />
            <p className="field-hint">Formatting: start a line with <code>## </code> for a heading, <code>- </code> for bullets, <code>**bold**</code>, and <code>[link text](https://…)</code>. Leave a blank line between paragraphs.</p>
          </>
        )}
        {error && <p className="field-error">{error}</p>}
        <div className="flex justify-between gap-2">
          {!isNew ? <button type="button" className="btn-ghost text-danger" onClick={() => { if (confirm("Delete this page?")) start(async () => { const r = await deletePageAction(p.slug); toast(r.ok ? r.message! : r.error, r.ok ? "success" : "error"); if (r.ok) router.push("/admin/pages"); }); }}>Delete</button> : <span />}
          <div className="flex gap-2">{!isNew && <a href={`/pages/${p.slug}`} target="_blank" rel="noopener" className="btn-ghost">View ↗</a>}<button disabled={pending} onClick={save} className="btn-primary">{pending ? "Saving…" : "Save page"}</button></div>
        </div>
      </div>
    </div>
  );
}
