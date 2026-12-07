"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { saveProductAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import { slugify, skuPart } from "@/lib/slug";
import { ImageManager, type EditorImage } from "./image-manager";
import { SizeGuideEditor } from "./size-guide-editor";
import { uploadVideo } from "./upload";
import { VideoPlayer } from "@/components/store/video-player";
import { parseVideo, VIDEO_LINK_HELP } from "@/lib/size-guide";
import type { SizeGuide } from "@/lib/types";

type Variant = { id?: string; sku: string; size: string; color: string; colorHex: string | null; stock: number; stockBase?: number | null; isActive: boolean };
export type EditorProduct = {
  id?: string; name: string; slug: string; categoryId: string | null; description: string; fabric: string; care: string;
  fitNotes: string; modelInfo: string; specs: { label: string; value: string }[]; price: number; mrp: number | null;
  status: "draft" | "published" | "archived"; isFeatured: boolean; isNew: boolean; tags: string[]; seoTitle: string; seoDescription: string;
  images: EditorImage[]; variants: Variant[];
  /** This product's own size chart; null = use the category chart, then the store chart. */
  sizeGuide: SizeGuide | null; videoUrl: string;
};

const SIZE_PRESETS: [string, string[]][] = [
  ["S – XXL", ["S", "M", "L", "XL", "XXL"]],
  ["XS – 3XL", ["XS", "S", "M", "L", "XL", "XXL", "3XL"]],
  ["Bra 32B – 38D", ["32B", "32C", "34B", "34C", "34D", "36B", "36C", "36D", "38B", "38C", "38D"]],
  ["Free size", ["Free"]],
];
const SPEC_SUGGESTIONS = ["Padding", "Wiring", "Coverage", "Closure", "Straps", "Stretch", "Lining", "Rise", "Pack of", "Origin"];
const COLOR_SWATCHES: [string, string][] = [["Black", "#1c1c1c"], ["Nude", "#d9b8a0"], ["White", "#f7f7f2"], ["Maroon", "#5a1f2b"], ["Blush", "#e8b4b8"], ["Navy", "#1f2a44"], ["Skin", "#e3c2a5"], ["Red", "#a3202c"]];

const toRupees = (p: number | null) => (p == null ? "" : String(p / 100));
const toPaise = (s: string) => (s.trim() === "" ? null : Math.round(Number(s) * 100));

export function ProductEditor({ initial, categories }: { initial: EditorProduct; categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const [p, setP] = useState<EditorProduct>(initial);
  const [priceStr, setPriceStr] = useState(toRupees(initial.price || null));
  const [mrpStr, setMrpStr] = useState(toRupees(initial.mrp));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, start] = useTransition();
  const [sizeInput, setSizeInput] = useState("");
  const [newColor, setNewColor] = useState({ name: "", hex: "#1c1c1c" });
  const [tagInput, setTagInput] = useState(initial.tags.join(", "));
  const [customChart, setCustomChart] = useState(!!initial.sizeGuide);
  const [guideBusy, setGuideBusy] = useState(false);
  const [videoPct, setVideoPct] = useState<number | null>(null);
  const [videoLink, setVideoLink] = useState("");
  const [videoError, setVideoError] = useState<string | null>(null);
  const mediaBusy = guideBusy || videoPct !== null;

  async function pickVideo(f: File) {
    setVideoError(null); setVideoPct(0);
    try { const url = await uploadVideo(f, setVideoPct); setP((x) => ({ ...x, videoUrl: url })); setDirty(true); }
    catch (e) { setVideoError((e as Error).message); }
    finally { setVideoPct(null); }
  }
  function addVideoLink() {
    const v = videoLink.trim();
    if (!parseVideo(v)) { setVideoError(VIDEO_LINK_HELP); return; }
    setVideoError(null); setVideoLink(""); setP((x) => ({ ...x, videoUrl: v })); setDirty(true);
  }

  const set = <K extends keyof EditorProduct>(k: K, v: EditorProduct[K]) => { setP((x) => ({ ...x, [k]: v })); setDirty(true); };

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const sizes = useMemo(() => [...new Set(p.variants.map((v) => v.size))], [p.variants]);
  const colors = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const v of p.variants) if (!m.has(v.color)) m.set(v.color, v.colorHex);
    return [...m].map(([name, hex]) => ({ name, hex }));
  }, [p.variants]);
  const namedColors = colors.filter((c) => c.name);

  // Short per-product code keeps auto SKUs unique even when two products share a name prefix.
  const [code] = useState(() => (initial.id ?? Math.random().toString(16).slice(2)).replace(/-/g, "").slice(0, 4).toUpperCase());
  function skuFor(size: string, color: string) {
    const base = skuPart(p.name || "CI").slice(0, 5) + code;
    return [base, color ? skuPart(color).slice(0, 3) : "", skuPart(size)].filter(Boolean).join("-");
  }

  /** Rebuilds the size × colour grid, keeping stock/SKU of combinations that already exist. */
  function rebuild(nextSizes: string[], nextColors: { name: string; hex: string | null }[]) {
    const cols = nextColors.length ? nextColors : [{ name: "", hex: null }];
    const out: Variant[] = [];
    for (const c of cols) for (const s of nextSizes) {
      const ex = p.variants.find((v) => v.size === s && v.color === c.name);
      out.push(ex ? { ...ex, colorHex: c.hex } : { sku: skuFor(s, c.name), size: s, color: c.name, colorHex: c.hex, stock: 0, isActive: true });
    }
    set("variants", out);
  }
  const addSizes = (list: string[]) => {
    const clean = list.map((s) => s.trim().toUpperCase().replace(/^FREE$/, "Free")).filter((s) => s && s.length <= 20);
    rebuild([...new Set([...sizes, ...clean])], namedColors.length ? namedColors : colors.filter((c) => c.name));
  };
  const removeSize = (s: string) => rebuild(sizes.filter((x) => x !== s), namedColors);
  const addColor = (name: string, hex: string) => {
    const n = name.trim();
    if (!n || namedColors.some((c) => c.name.toLowerCase() === n.toLowerCase())) return;
    const next = [...namedColors, { name: n, hex }];
    // If variants had no colour yet, convert them to this first colour keeping stock.
    if (namedColors.length === 0 && p.variants.length) {
      set("variants", p.variants.map((v) => ({ ...v, color: n, colorHex: hex, sku: v.sku })));
      return;
    }
    rebuild(sizes, next);
  };
  const removeColor = (name: string) => rebuild(sizes, namedColors.filter((c) => c.name !== name));
  const updateVariant = (i: number, patch: Partial<Variant>) => set("variants", p.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  function save(status?: EditorProduct["status"]) {
    setFormError(null);
    const price = toPaise(priceStr);
    const mrp = toPaise(mrpStr);
    if (mediaBusy) { setFormError("Please wait for the upload to finish."); return; }
    if (price == null || !Number.isFinite(price)) { setErrors({ price: "Enter the selling price" }); setFormError("Enter the selling price"); return; }
    const payload = {
      ...p, status: status ?? p.status, price, mrp: mrp && Number.isFinite(mrp) ? mrp : null,
      tags: tagInput.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      specs: p.specs.filter((s) => s.label.trim() && s.value.trim()),
      slug: p.slug.trim(),
    };
    start(async () => {
      try {
        const res = await saveProductAction(payload);
        if (!res.ok) {
          setErrors(res.fieldErrors ?? {});
          setFormError(res.error);
          toast(res.error, "error");
          return;
        }
        setErrors({});
        setDirty(false);
        // Show the real stock now saved, and use it as the baseline for the next save.
        setP((x) => ({
          ...x,
          status: payload.status,
          variants: res.variants ? res.variants.map((v) => ({ ...v, stockBase: v.stock })) : x.variants,
        }));
        toast(res.message ?? "Saved", "success");
        if (!p.id && res.id) router.replace(`/admin/products/${res.id}`);
        else router.refresh();
      } catch {
        setFormError("Network problem — your changes are still here. Please try again.");
      }
    });
  }

  const err = (k: string) => errors[k] ?? Object.entries(errors).find(([key]) => key.startsWith(k + "."))?.[1];
  const totalStock = p.variants.filter((v) => v.isActive).reduce((n, v) => n + (Number(v.stock) || 0), 0);

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/products" className="text-sm text-muted hover:text-ink">← Products</Link>
          <h1 className="mt-1 font-serif text-3xl text-wine sm:text-4xl">{p.id ? p.name || "Edit product" : "New product"}</h1>
        </div>
        {p.id && p.status === "published" && <a href={`/p/${p.slug}`} target="_blank" rel="noopener" className="btn-ghost">View on store ↗</a>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card-admin space-y-4">
            <h2 className="font-semibold">Basic details</h2>
            <div>
              <label htmlFor="name" className="field-label">Product name *</label>
              <input id="name" value={p.name} onChange={(e) => set("name", e.target.value)} className="input" maxLength={160} aria-invalid={!!err("name")} placeholder="e.g. Everyday Cotton T-shirt Bra" />
              {err("name") && <p className="field-error">{err("name")}</p>}
            </div>
            <div>
              <label htmlFor="desc" className="field-label">Description</label>
              <textarea id="desc" value={p.description} onChange={(e) => set("description", e.target.value)} rows={5} className="input" maxLength={5000} placeholder="What makes it special? How does it feel and fit?" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fabric" className="field-label">Fabric / composition</label>
                <input id="fabric" value={p.fabric} onChange={(e) => set("fabric", e.target.value)} className="input" maxLength={500} placeholder="92% cotton, 8% elastane" />
              </div>
              <div>
                <label htmlFor="care" className="field-label">Care instructions</label>
                <input id="care" value={p.care} onChange={(e) => set("care", e.target.value)} className="input" maxLength={1000} placeholder="Hand wash cold. Do not tumble dry." />
              </div>
              <div>
                <label htmlFor="fit" className="field-label">Fit note</label>
                <input id="fit" value={p.fitNotes} onChange={(e) => set("fitNotes", e.target.value)} className="input" maxLength={1000} placeholder="True to size. Between sizes? Go up." />
              </div>
              <div>
                <label htmlFor="model" className="field-label">Model info</label>
                <input id="model" value={p.modelInfo} onChange={(e) => set("modelInfo", e.target.value)} className="input" maxLength={300} placeholder="Model is 5'6&quot; and wears 34C" />
              </div>
            </div>
          </section>

          <section className="card-admin">
            <h2 className="mb-1 font-semibold">Photos</h2>
            <p className="mb-4 text-sm text-muted">Order: front, back, side, detail, fabric close-up, lifestyle. Drag to reorder.</p>
            <ImageManager images={p.images} onChange={(next) => { setP((x) => ({ ...x, images: typeof next === "function" ? next(x.images) : next })); setDirty(true); }} colors={namedColors.map((c) => c.name)} error={err("images")} />
          </section>

          <section className="card-admin space-y-3">
            <div>
              <h2 className="font-semibold">Product video <span className="font-normal text-muted">(optional)</span></h2>
              <p className="text-sm text-muted">Shown in the photo gallery as “▶ Video”. Upload an MP4/MOV up to 50 MB, or paste a YouTube link. Vertical phone videos work well.</p>
            </div>
            {p.videoUrl ? (
              <div className="max-w-xs space-y-2">
                <div className="relative aspect-[3/4]"><VideoPlayer src={p.videoUrl} title={`${p.name || "Product"} video`} fill /></div>
                <button type="button" onClick={() => set("videoUrl", "")} className="text-xs text-danger underline">Remove video</button>
              </div>
            ) : (
              <div className="space-y-2">
                {videoPct !== null ? (
                  <div className="max-w-md" role="status" aria-live="polite">
                    <div className="h-2 overflow-hidden rounded bg-sand"><div className="h-full bg-plum transition-all" style={{ width: `${videoPct}%` }} /></div>
                    <p className="mt-1 text-xs text-muted">Uploading video… {videoPct}% — keep this page open.</p>
                  </div>
                ) : (
                  <label className="btn-secondary !min-h-9 cursor-pointer !py-1 text-xs">Upload video
                    <input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickVideo(f); }} />
                  </label>
                )}
                <div className="flex max-w-md gap-2">
                  <input value={videoLink} onChange={(e) => setVideoLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addVideoLink(); } }} placeholder="…or paste a YouTube link" className="input !min-h-9 !py-1 text-sm" maxLength={600} aria-label="YouTube link" />
                  <button type="button" onClick={addVideoLink} disabled={!videoLink.trim()} className="btn-secondary !min-h-9 !py-1 text-xs">Add</button>
                </div>
              </div>
            )}
            {(videoError || err("videoUrl")) && <p className="field-error" role="alert">{videoError ?? err("videoUrl")}</p>}
          </section>

          <section className="card-admin space-y-5">
            <div>
              <h2 className="font-semibold">Sizes, colours &amp; stock</h2>
              <p className="text-sm text-muted">Add sizes and colours — a stock grid is created automatically.</p>
            </div>
            <div>
              <p className="field-label">Sizes</p>
              <div className="flex flex-wrap gap-2">
                {sizes.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-full bg-sand px-3 py-1 text-sm">{s}
                    <button type="button" onClick={() => removeSize(s)} className="ml-1 text-muted hover:text-danger" aria-label={`Remove size ${s}`}>×</button></span>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <input value={sizeInput} onChange={(e) => setSizeInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSizes(sizeInput.split(/[,\s]+/)); setSizeInput(""); } }}
                  placeholder="Type sizes, e.g. 34B, 36C" className="input !min-h-10 max-w-xs" />
                <button type="button" onClick={() => { addSizes(sizeInput.split(/[,\s]+/)); setSizeInput(""); }} className="btn-secondary !min-h-10 !py-1.5">Add</button>
                <span className="mx-1 self-center text-xs text-muted">or quick add:</span>
                {SIZE_PRESETS.map(([l, list]) => <button key={l} type="button" onClick={() => addSizes(list)} className="rounded border border-line px-2.5 py-1 text-xs hover:border-ink">{l}</button>)}
              </div>
            </div>
            <div>
              <p className="field-label">Colours <span className="font-normal text-muted">(optional)</span></p>
              <div className="flex flex-wrap gap-2">
                {namedColors.map((c) => (
                  <span key={c.name} className="inline-flex items-center gap-2 rounded-full bg-sand px-3 py-1 text-sm">
                    <span className="size-3.5 rounded-full border border-line" style={{ background: c.hex ?? "#ccc" }} />{c.name}
                    <button type="button" onClick={() => removeColor(c.name)} className="text-muted hover:text-danger" aria-label={`Remove colour ${c.name}`}>×</button></span>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input value={newColor.name} onChange={(e) => setNewColor((c) => ({ ...c, name: e.target.value }))} placeholder="Colour name" className="input !min-h-10 max-w-[160px]" maxLength={40}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor(newColor.name, newColor.hex); setNewColor((c) => ({ ...c, name: "" })); } }} />
                <input type="color" value={newColor.hex} onChange={(e) => setNewColor((c) => ({ ...c, hex: e.target.value }))} className="h-10 w-12 cursor-pointer border border-line bg-white" aria-label="Colour swatch" />
                <button type="button" onClick={() => { addColor(newColor.name, newColor.hex); setNewColor((c) => ({ ...c, name: "" })); }} className="btn-secondary !min-h-10 !py-1.5">Add colour</button>
                {COLOR_SWATCHES.filter(([n]) => !namedColors.some((c) => c.name === n)).slice(0, 6).map(([n, h]) => (
                  <button key={n} type="button" onClick={() => addColor(n, h)} className="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs hover:border-ink"><span className="size-3 rounded-full border border-line" style={{ background: h }} />{n}</button>
                ))}
              </div>
            </div>

            {p.variants.length > 0 ? (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted">{p.variants.length} variant{p.variants.length === 1 ? "" : "s"} · {totalStock} in stock</p>
                  <button type="button" className="text-xs underline" onClick={() => {
                    const v = prompt("Set stock for ALL variants to:", "10");
                    const n = v == null ? NaN : Math.floor(Number(v));
                    if (Number.isFinite(n) && n >= 0) set("variants", p.variants.map((x) => ({ ...x, stock: n })));
                  }}>Set all stock…</button>
                </div>
                <div className="overflow-x-auto rounded border border-line">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead className="bg-ivory text-left text-xs uppercase tracking-wider text-muted">
                      <tr><th className="p-2.5">Size</th><th className="p-2.5">Colour</th><th className="p-2.5">SKU</th><th className="p-2.5">Stock</th><th className="p-2.5">On sale</th></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {p.variants.map((v, i) => (
                        <tr key={`${v.size}|${v.color}`} className={v.isActive ? "" : "opacity-50"}>
                          <td className="p-2.5 font-medium">{v.size}</td>
                          <td className="p-2.5">{v.color || "—"}</td>
                          <td className="p-2.5"><input value={v.sku} onChange={(e) => updateVariant(i, { sku: e.target.value.toUpperCase() })} className="input !min-h-9 !py-1 font-mono !text-xs" maxLength={60} aria-label={`SKU for ${v.size} ${v.color}`} /></td>
                          <td className="p-2.5"><input type="number" min={0} max={1000000} inputMode="numeric" value={Number.isFinite(v.stock) ? v.stock : 0}
                            onChange={(e) => updateVariant(i, { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="input !min-h-9 w-24 !py-1" aria-label={`Stock for ${v.size} ${v.color}`} /></td>
                          <td className="p-2.5"><input type="checkbox" checked={v.isActive} onChange={(e) => updateVariant(i, { isActive: e.target.checked })} className="size-4 accent-plum" aria-label={`Sell ${v.size} ${v.color}`} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : <p className="rounded bg-ivory p-4 text-sm text-muted">Add at least one size to start selling.</p>}
            {err("variants") && <p className="field-error">{err("variants")}</p>}
          </section>

          <section className="card-admin space-y-4">
            <div>
              <h2 className="font-semibold">Size chart</h2>
              <p className="text-sm text-muted">Shown when a customer taps “Size guide” on this product.</p>
            </div>
            <div className="space-y-2 text-sm">
              <label className="flex items-start gap-2"><input type="radio" name="chart-mode" className="mt-1 accent-plum" checked={!customChart}
                onChange={() => { setCustomChart(false); set("sizeGuide", null); }} />
                <span>Use the standard chart <span className="block text-xs text-muted">The category’s chart if it has one, otherwise your main chart (Admin → Size chart).</span></span></label>
              <label className="flex items-start gap-2"><input type="radio" name="chart-mode" className="mt-1 accent-plum" checked={customChart}
                onChange={() => setCustomChart(true)} />
                <span>A special chart for this product only <span className="block text-xs text-muted">Table, chart picture and/or video.</span></span></label>
            </div>
            {customChart && (
              <div className="rounded border border-line p-4">
                <SizeGuideEditor value={p.sizeGuide} onChange={(g) => set("sizeGuide", g)} onBusy={setGuideBusy} emptyText="Start from a template, or upload a chart picture or video below." />
              </div>
            )}
            {err("sizeGuide") && <p className="field-error">{err("sizeGuide")}</p>}
          </section>

          <section className="card-admin space-y-3">
            <h2 className="font-semibold">Specifications</h2>
            <p className="text-sm text-muted">Shown in the “Product details” table. Only add facts you are sure of.</p>
            {p.specs.map((s, i) => (
              <div key={i} className="flex gap-2">
                <input value={s.label} onChange={(e) => set("specs", p.specs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" className="input !min-h-10 max-w-[180px]" maxLength={60} list="spec-labels" />
                <input value={s.value} onChange={(e) => set("specs", p.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder="Value" className="input !min-h-10" maxLength={300} />
                <button type="button" onClick={() => set("specs", p.specs.filter((_, j) => j !== i))} className="px-2 text-muted hover:text-danger" aria-label="Remove specification">×</button>
              </div>
            ))}
            <datalist id="spec-labels">{SPEC_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => set("specs", [...p.specs, { label: "", value: "" }])} className="btn-secondary !min-h-9 !py-1 text-xs">+ Add row</button>
              {SPEC_SUGGESTIONS.filter((s) => !p.specs.some((x) => x.label === s)).slice(0, 6).map((s) => (
                <button key={s} type="button" onClick={() => set("specs", [...p.specs, { label: s, value: "" }])} className="rounded border border-line px-2.5 py-1 text-xs hover:border-ink">+ {s}</button>
              ))}
            </div>
          </section>

          <section className="card-admin space-y-4">
            <h2 className="font-semibold">Search engine listing <span className="font-normal text-muted">(optional)</span></h2>
            <div>
              <label htmlFor="slug" className="field-label">Web address</label>
              <div className="flex items-center gap-1 text-sm"><span className="text-muted">/p/</span>
                <input id="slug" value={p.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} onBlur={(e) => set("slug", slugify(e.target.value))} placeholder={slugify(p.name) || "auto from name"} className="input !min-h-10" maxLength={80} aria-invalid={!!err("slug")} />
              </div>
              {err("slug") ? <p className="field-error">{err("slug")}</p> : <p className="field-hint">Leave empty to create from the name. Changing it later breaks old links.</p>}
            </div>
            <div><label htmlFor="seot" className="field-label">Title</label><input id="seot" value={p.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} className="input" maxLength={70} placeholder={p.name} /></div>
            <div><label htmlFor="seod" className="field-label">Description</label><textarea id="seod" value={p.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} className="input" rows={2} maxLength={170} /></div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card-admin space-y-4">
            <h2 className="font-semibold">Visibility</h2>
            <div className="grid grid-cols-3 gap-1 rounded bg-ivory p-1 text-sm">
              {(["draft", "published", "archived"] as const).map((s) => (
                <button key={s} type="button" onClick={() => set("status", s)} className={`rounded px-2 py-2 capitalize ${p.status === s ? "bg-white font-medium shadow-sm" : "text-muted"}`}>{s === "published" ? "Live" : s}</button>
              ))}
            </div>
            <p className="text-xs text-muted">{p.status === "published" ? "Visible to shoppers as soon as you save." : p.status === "draft" ? "Hidden. Only you can see it here." : "Hidden from the store, kept for records."}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} className="size-4 accent-plum" /> Show in Bestsellers on homepage</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.isNew} onChange={(e) => set("isNew", e.target.checked)} className="size-4 accent-plum" /> Show “New” badge</label>
          </section>
          <section className="card-admin space-y-4">
            <h2 className="font-semibold">Pricing</h2>
            <div>
              <label htmlFor="price" className="field-label">Selling price (₹) *</label>
              <input id="price" inputMode="decimal" value={priceStr} onChange={(e) => { setPriceStr(e.target.value.replace(/[^\d.]/g, "")); setDirty(true); }} className="input" placeholder="799" aria-invalid={!!err("price")} />
              {err("price") && <p className="field-error">{err("price")}</p>}
            </div>
            <div>
              <label htmlFor="mrp" className="field-label">MRP (₹) <span className="font-normal text-muted">optional</span></label>
              <input id="mrp" inputMode="decimal" value={mrpStr} onChange={(e) => { setMrpStr(e.target.value.replace(/[^\d.]/g, "")); setDirty(true); }} className="input" placeholder="Only if genuinely higher" aria-invalid={!!err("mrp")} />
              {err("mrp") ? <p className="field-error">{err("mrp")}</p> : <p className="field-hint">Shown crossed out with a discount %.</p>}
            </div>
          </section>
          <section className="card-admin space-y-4">
            <h2 className="font-semibold">Organisation</h2>
            <div>
              <label htmlFor="cat" className="field-label">Category</label>
              <select id="cat" value={p.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)} className="input" aria-invalid={!!err("categoryId")}>
                <option value="">Choose…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {err("categoryId") && <p className="field-error">{err("categoryId")}</p>}
              {categories.length === 0 && <p className="field-hint"><Link href="/admin/categories" className="underline">Create a category</Link> first.</p>}
            </div>
            <div>
              <label htmlFor="tags" className="field-label">Search keywords</label>
              <input id="tags" value={tagInput} onChange={(e) => { setTagInput(e.target.value); setDirty(true); }} className="input" placeholder="cotton, non-wired, everyday" />
              <p className="field-hint">Comma separated. Helps shoppers find it in search.</p>
            </div>
          </section>
        </div>
      </div>

      {/* Sticky save bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:left-[230px]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <p className={`text-sm ${formError ? "text-danger" : "text-muted"}`} role={formError ? "alert" : undefined}>{formError ?? (mediaBusy ? "Uploading… please wait" : dirty ? "Unsaved changes" : "All changes saved")}</p>
          <div className="flex gap-2">
            {p.status !== "published" && <button type="button" disabled={saving || mediaBusy} onClick={() => save()} className="btn-secondary">Save draft</button>}
            <button type="button" disabled={saving || mediaBusy} onClick={() => save(p.status === "archived" ? "archived" : "published")} className="btn-primary">
              {saving ? "Saving…" : p.status === "published" ? "Save & update live" : p.status === "archived" ? "Save" : "Save & publish"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
