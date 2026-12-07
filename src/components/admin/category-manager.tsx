"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deleteCategoryAction, saveCategoryAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import type { Category, SizeGuide } from "@/lib/types";
import { SizeGuideEditor } from "./size-guide-editor";
import { uploadImage } from "./upload";


type Draft = { id?: string; name: string; slug: string; description: string; imageUrl: string | null; sortOrder: number; isActive: boolean; sizeGuide: SizeGuide | null };
const blank: Draft = { name: "", slug: "", description: "", imageUrl: null, sortOrder: 0, isActive: true, sizeGuide: null };

export function CategoryManager({ categories, counts }: { categories: Category[]; counts: Record<string, number> }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [guideBusy, setGuideBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);

  const open = (c?: Category) => {
    setError(null);
    setEditing(c ? { id: c.id, name: c.name, slug: c.slug, description: c.description, imageUrl: c.image_url, sortOrder: c.sort_order, isActive: c.is_active, sizeGuide: c.size_guide } : { ...blank, sortOrder: categories.length });
  };
  const upd = (patch: Partial<Draft>) => setEditing((e) => (e ? { ...e, ...patch } : e));

  function save() {
    if (!editing) return;
    start(async () => {
      const r = await saveCategoryAction(editing);
      if (!r.ok) { setError(r.error); return; }
      toast(r.message ?? "Saved", "success");
      setEditing(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl text-wine">Categories</h1>
        <button onClick={() => open()} className="btn-primary">+ Add category</button>
      </div>
      {categories.length === 0 ? (
        <div className="card-admin py-14 text-center text-muted">No categories yet. Start with e.g. “Bras”, “Panties”, “Sleepwear”.</div>
      ) : (
        <ul className="card-admin divide-y divide-line !p-0">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-4 p-4">
              <span className="relative h-14 w-12 shrink-0 overflow-hidden bg-sand">{c.image_url && <Image src={c.image_url} alt="" fill sizes="48px" className="object-cover" />}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.name} {!c.is_active && <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-muted">Hidden</span>}</p>
                <p className="text-xs text-muted">/c/{c.slug} · {counts[c.id] ?? 0} product(s) · {c.size_guide ? "Size chart ✓" : "No size chart"}</p>
              </div>
              <button onClick={() => open(c)} className="btn-ghost text-sm">Edit</button>
              <button onClick={() => { if (confirm(`Delete “${c.name}”?`)) start(async () => { const r = await deleteCategoryAction(c.id); toast(r.ok ? r.message! : r.error, r.ok ? "success" : "error"); router.refresh(); }); }} className="btn-ghost text-sm text-danger">Delete</button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-ink/40" onClick={() => !pending && setEditing(null)}>
          <div className="h-full w-full max-w-2xl animate-slide-in overflow-y-auto bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between"><h2 className="font-serif text-3xl text-wine">{editing.id ? "Edit category" : "New category"}</h2>
              <button onClick={() => setEditing(null)} className="btn-ghost" aria-label="Close">✕</button></div>
            <div className="space-y-4">
              <div><label className="field-label" htmlFor="cn">Name *</label><input id="cn" className="input" value={editing.name} onChange={(e) => upd({ name: e.target.value })} maxLength={120} autoFocus /></div>
              <div><label className="field-label" htmlFor="cd">Short description</label><textarea id="cd" className="input" rows={2} value={editing.description} onChange={(e) => upd({ description: e.target.value })} maxLength={1000} /></div>
              <div>
                <p className="field-label">Tile image</p>
                <div className="flex items-center gap-4">
                  <span className="relative h-24 w-20 overflow-hidden bg-sand">{editing.imageUrl && <Image src={editing.imageUrl} alt="" fill sizes="80px" className="object-cover" />}</span>
                  <button type="button" disabled={uploading} onClick={() => file.current?.click()} className="btn-secondary">{uploading ? "Uploading…" : editing.imageUrl ? "Replace" : "Upload"}</button>
                  {editing.imageUrl && <button type="button" onClick={() => upd({ imageUrl: null })} className="text-sm text-danger underline">Remove</button>}
                  <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
                    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
                    setUploading(true);
                    try { upd({ imageUrl: (await uploadImage(f)).url }); } catch (err) { setError((err as Error).message); } finally { setUploading(false); }
                  }} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="field-label" htmlFor="co">Display order</label><input id="co" type="number" className="input" value={editing.sortOrder} onChange={(e) => upd({ sortOrder: Math.trunc(Number(e.target.value) || 0) })} /></div>
                <label className="mt-7 flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-plum" checked={editing.isActive} onChange={(e) => upd({ isActive: e.target.checked })} /> Show in store menu</label>
              </div>

              <div className="border-t border-line pt-5">
                <p className="mb-1 font-semibold">Size chart for this category</p>
                <p className="mb-4 text-xs text-muted">Optional. Without one, products here show your main store size chart (Admin → Size chart).</p>
                <SizeGuideEditor value={editing.sizeGuide} onChange={(g) => upd({ sizeGuide: g })} onBusy={setGuideBusy} />
              </div>
              {error && <p className="field-error" role="alert">{error}</p>}
              <div className="flex justify-end gap-2 border-t border-line pt-5">
                <button type="button" onClick={() => setEditing(null)} className="btn-ghost">Cancel</button>
                <button type="button" disabled={pending || uploading || guideBusy} onClick={save} className="btn-primary">{pending ? "Saving…" : "Save category"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
