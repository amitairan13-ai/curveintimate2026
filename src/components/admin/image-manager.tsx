"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { uploadImage } from "./upload";

export type EditorImage = { url: string; alt: string; color: string | null; width: number | null; height: number | null };

export function ImageManager({ images, onChange, colors, error }: { images: EditorImage[]; onChange: (next: EditorImage[] | ((prev: EditorImage[]) => EditorImage[])) => void; colors: string[]; error?: string }) {
  const [uploading, setUploading] = useState<{ name: string; status: "pending" | "error"; msg?: string }[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).slice(0, Math.max(0, 20 - images.length));
    if (!list.length) return;
    setUploading((u) => [...u, ...list.map((f) => ({ name: f.name, status: "pending" as const }))]);
    // Upload two at a time so a slow connection still makes steady progress.
    const queue = [...list];
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift()!;
        try {
          const up = await uploadImage(f);
          onChange((prev) => [...prev, { url: up.url, alt: "", color: null, width: up.width, height: up.height }]);
          setUploading((u) => u.filter((x) => x.name !== f.name));
        } catch (e) {
          setUploading((u) => u.map((x) => (x.name === f.name ? { ...x, status: "error", msg: (e as Error).message } : x)));
        }
      }
    };
    await Promise.all([worker(), worker()]);
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  };
  const update = (i: number, patch: Partial<EditorImage>) => onChange(images.map((im, j) => (j === i ? { ...im, ...patch } : im)));

  return (
    <div>
      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); } }}
        onClick={() => input.current?.click()}
        role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors ${dragOver ? "border-plum bg-sand/60" : "border-line bg-ivory hover:border-plum/60"}`}
      >
        <p className="font-medium">Drop photos here or <span className="text-plum underline">browse</span></p>
        <p className="mt-1 text-xs text-muted">JPG, PNG or WebP · up to 20 photos · first photo is the main image. Portrait (3:4) looks best.</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
      </div>
      {error && <p className="field-error">{error}</p>}

      {uploading.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {uploading.map((u) => (
            <li key={u.name} className={u.status === "error" ? "text-danger" : "text-muted"}>
              {u.status === "pending" ? `Uploading ${u.name}…` : `${u.name}: ${u.msg}`}
              {u.status === "error" && <button type="button" className="ml-2 underline" onClick={() => setUploading((x) => x.filter((y) => y.name !== u.name))}>Dismiss</button>}
            </li>
          ))}
        </ul>
      )}

      {images.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {images.map((im, i) => (
            <li key={im.url} draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => { if (dragIdx !== null) e.preventDefault(); }}
              onDrop={(e) => { if (dragIdx !== null) { e.preventDefault(); move(dragIdx, i); setDragIdx(null); } }} onDragEnd={() => setDragIdx(null)}
              className={`rounded-md border bg-white p-2 ${dragIdx === i ? "opacity-40" : ""} ${i === 0 ? "border-plum" : "border-line"}`}>
              <div className="relative aspect-[3/4] cursor-move overflow-hidden bg-sand">
                <Image src={im.url} alt={im.alt} fill sizes="200px" className="object-cover" />
                {i === 0 && <span className="absolute left-1 top-1 bg-plum px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Main</span>}
              </div>
              <input value={im.alt} onChange={(e) => update(i, { alt: e.target.value })} placeholder="Describe photo (optional)" maxLength={200} className="input mt-2 !min-h-9 !px-2 !py-1 !text-xs" aria-label={`Photo ${i + 1} description`} />
              {colors.length > 1 && (
                <select value={im.color ?? ""} onChange={(e) => update(i, { color: e.target.value || null })} className="input mt-1.5 !min-h-9 !px-2 !py-1 !text-xs" aria-label={`Photo ${i + 1} colour`}>
                  <option value="">All colours</option>
                  {colors.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              <div className="mt-1.5 flex items-center justify-between text-xs">
                <span className="flex gap-1">
                  <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded px-1.5 py-1 hover:bg-sand disabled:opacity-30" aria-label="Move left">←</button>
                  <button type="button" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} className="rounded px-1.5 py-1 hover:bg-sand disabled:opacity-30" aria-label="Move right">→</button>
                  {i !== 0 && <button type="button" onClick={() => move(i, 0)} className="rounded px-1.5 py-1 hover:bg-sand">Make main</button>}
                </span>
                <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i))} className="rounded px-1.5 py-1 text-danger hover:bg-sand">Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
