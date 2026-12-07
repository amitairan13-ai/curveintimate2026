"use client";
/* eslint-disable @next/next/no-img-element -- admin preview of an uploaded chart */

import { useEffect, useRef, useState } from "react";
import { VideoPlayer } from "@/components/store/video-player";
import { BRA_TEMPLATE, INDIA_SIZE_CHART, PANTY_TEMPLATE, parseVideo, VIDEO_LINK_HELP } from "@/lib/size-guide";
import type { SizeGuide } from "@/lib/types";
import { uploadImage, uploadVideo } from "./upload";

const EMPTY: SizeGuide = { unit: "inches", columns: [], rows: [], notes: "", image: null, video: null };
const clone = (g: SizeGuide): SizeGuide => structuredClone(g);

/**
 * Edits one size chart: a table, a chart picture and a how-to-measure video, in any combination.
 * `onBusy` reports uploads in progress so the parent can hold its Save button.
 */
export function SizeGuideEditor({ value, onChange, onBusy, emptyText }: {
  value: SizeGuide | null;
  onChange: (g: SizeGuide | null) => void;
  onBusy?: (busy: boolean) => void;
  emptyText?: string;
}) {
  const g = value;
  const [imgBusy, setImgBusy] = useState(false);
  const [videoPct, setVideoPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const imgInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const upd = (patch: Partial<SizeGuide>) => onChange({ ...(g ?? EMPTY), ...patch });
  const uploading = imgBusy || videoPct !== null;
  useEffect(() => { onBusy?.(uploading); }, [uploading, onBusy]);
  const hasTable = !!g && g.columns.length > 0;

  async function pickImage(f: File) {
    setError(null); setImgBusy(true);
    try { upd({ image: (await uploadImage(f)).url }); } catch (e) { setError((e as Error).message); } finally { setImgBusy(false); }
  }
  async function pickVideo(f: File) {
    setError(null); setVideoPct(0);
    try { upd({ video: await uploadVideo(f, setVideoPct) }); } catch (e) { setError((e as Error).message); } finally { setVideoPct(null); }
  }
  function addLink() {
    const v = link.trim();
    if (!parseVideo(v)) { setError(VIDEO_LINK_HELP); return; }
    setError(null); setLink(""); upd({ video: v });
  }

  return (
    <div className="space-y-5">
      {/* ---- Table ---- */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Size table</p>
          {hasTable && <button type="button" onClick={() => upd({ columns: [], rows: [] })} className="text-xs text-danger underline">Remove table</button>}
        </div>
        {!hasTable ? (
          <div className="mt-2 space-y-2">
            {emptyText && !g && <p className="text-sm text-muted">{emptyText}</p>}
            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" onClick={() => onChange({ ...clone(INDIA_SIZE_CHART), image: g?.image ?? null, video: g?.video ?? null })} className="rounded border border-plum px-2.5 py-1.5 font-medium text-plum hover:bg-plum hover:text-white">Use our India chart (L – 5XL)</button>
              <button type="button" onClick={() => onChange({ ...clone(BRA_TEMPLATE), image: g?.image ?? null, video: g?.video ?? null })} className="rounded border border-line px-2.5 py-1.5 hover:border-ink">Bra template</button>
              <button type="button" onClick={() => onChange({ ...clone(PANTY_TEMPLATE), image: g?.image ?? null, video: g?.video ?? null })} className="rounded border border-line px-2.5 py-1.5 hover:border-ink">Panty / apparel template</button>
              <button type="button" onClick={() => upd({ columns: ["Size", "Bust", "Waist", "Hips"], rows: [["", "", "", ""]] })} className="rounded border border-line px-2.5 py-1.5 hover:border-ink">Blank table</button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-2 text-sm">Unit
              <select value={g!.unit} onChange={(e) => upd({ unit: e.target.value })} className="input !min-h-9 w-28 !py-1"><option>inches</option><option>cm</option></select>
            </div>
            <div className="overflow-x-auto">
              <table className="text-sm">
                <thead><tr>{g!.columns.map((c, j) => (
                  <th key={j} className="p-1"><div className="flex gap-1">
                    <input value={c} aria-label={`Column ${j + 1} name`} onChange={(e) => upd({ columns: g!.columns.map((x, k) => (k === j ? e.target.value : x)) })} className="input !min-h-9 w-32 !py-1 font-semibold" maxLength={40} />
                    {g!.columns.length > 1 && <button type="button" onClick={() => upd({ columns: g!.columns.filter((_, k) => k !== j), rows: g!.rows.map((r) => r.filter((_, k) => k !== j)) })} className="px-1 text-muted hover:text-danger" aria-label={`Remove column ${c}`}>×</button>}
                  </div></th>))}
                  <th className="p-1">{g!.columns.length < 10 && <button type="button" onClick={() => upd({ columns: [...g!.columns, "New"], rows: g!.rows.map((r) => [...r, ""]) })} className="whitespace-nowrap text-xs underline">+ column</button>}</th>
                </tr></thead>
                <tbody>{g!.rows.map((r, i) => (
                  <tr key={i}>{g!.columns.map((_, j) => (
                    <td key={j} className="p-1"><input value={r[j] ?? ""} aria-label={`Row ${i + 1}, ${g!.columns[j]}`} onChange={(e) => upd({ rows: g!.rows.map((row, k) => (k === i ? g!.columns.map((__, m) => (m === j ? e.target.value : row[m] ?? "")) : row)) })} className="input !min-h-9 w-32 !py-1" maxLength={40} /></td>))}
                    <td className="p-1"><button type="button" onClick={() => upd({ rows: g!.rows.filter((_, k) => k !== i) })} className="px-1 text-muted hover:text-danger" aria-label={`Remove row ${i + 1}`}>×</button></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
            {g!.rows.length < 40 && <button type="button" onClick={() => upd({ rows: [...g!.rows, g!.columns.map(() => "")] })} className="btn-secondary !min-h-9 !py-1 text-xs">+ Add row</button>}
          </div>
        )}
        {g && (
          <div className="mt-3"><label className="field-label" htmlFor="sg-notes">Note under chart</label>
            <input id="sg-notes" className="input" value={g.notes} onChange={(e) => upd({ notes: e.target.value })} maxLength={500} placeholder="e.g. If between sizes, size up for a relaxed fit." /></div>
        )}
      </div>

      {/* ---- Chart picture ---- */}
      <div className="border-t border-line pt-4">
        <p className="text-sm font-semibold">Size chart picture <span className="font-normal text-muted">(optional)</span></p>
        <p className="text-xs text-muted">Upload a designed chart image. Shown below the table, and customers can tap to zoom.</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {g?.image && <img src={g.image} alt="Size chart" className="h-24 w-auto border border-line bg-white" />}
          <button type="button" disabled={imgBusy} onClick={() => imgInput.current?.click()} className="btn-secondary !min-h-9 !py-1 text-xs">{imgBusy ? "Uploading…" : g?.image ? "Replace picture" : "Upload picture"}</button>
          {g?.image && <button type="button" onClick={() => upd({ image: null })} className="text-xs text-danger underline">Remove</button>}
          <input ref={imgInput} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickImage(f); }} />
        </div>
      </div>

      {/* ---- Video ---- */}
      <div className="border-t border-line pt-4">
        <p className="text-sm font-semibold">How-to-measure video <span className="font-normal text-muted">(optional)</span></p>
        <p className="text-xs text-muted">Upload an MP4/MOV up to 50 MB, or paste a YouTube link.</p>
        {g?.video ? (
          <div className="mt-2 max-w-md space-y-2">
            <VideoPlayer src={g.video} title="How to measure" />
            <button type="button" onClick={() => upd({ video: null })} className="text-xs text-danger underline">Remove video</button>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            {videoPct !== null ? (
              <div className="max-w-md" role="status" aria-live="polite">
                <div className="h-2 overflow-hidden rounded bg-sand"><div className="h-full bg-plum transition-all" style={{ width: `${videoPct}%` }} /></div>
                <p className="mt-1 text-xs text-muted">Uploading video… {videoPct}% — keep this page open.</p>
              </div>
            ) : (
              <button type="button" onClick={() => videoInput.current?.click()} className="btn-secondary !min-h-9 !py-1 text-xs">Upload video</button>
            )}
            <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickVideo(f); }} />
            <div className="flex max-w-md gap-2">
              <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }} placeholder="…or paste a YouTube link" className="input !min-h-9 !py-1 text-sm" maxLength={600} aria-label="YouTube link" />
              <button type="button" onClick={addLink} disabled={!link.trim()} className="btn-secondary !min-h-9 !py-1 text-xs">Add</button>
            </div>
          </div>
        )}
      </div>

      {error && <p className="field-error" role="alert">{error}</p>}
      {g && <button type="button" onClick={() => onChange(null)} className="text-xs text-danger underline">Remove this whole size chart</button>}
    </div>
  );
}
