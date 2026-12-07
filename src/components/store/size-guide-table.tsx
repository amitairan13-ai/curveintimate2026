/* eslint-disable @next/next/no-img-element -- chart pictures come from storage at their own size */
import type { SizeGuide } from "@/lib/types";
import { VideoPlayer } from "./video-player";

/** Shows a size chart: the table (if any), the chart picture (if any) and the video (if any). */
export function SizeGuideTable({ guide, caption }: { guide: SizeGuide; caption?: string }) {
  const hasTable = guide.columns.length > 0 && guide.rows.length > 0;
  return (
    <div className="space-y-5">
      {hasTable && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            {caption && <caption className="mb-2 text-left text-xs text-muted">{caption}</caption>}
            {!caption && <caption className="sr-only">Measurements in {guide.unit}</caption>}
            <thead>
              <tr className="bg-sand">
                {guide.columns.map((c, i) => (
                  <th key={i} scope="col" className="border border-line px-3 py-2 text-left font-semibold">
                    {c}{i > 0 && <span className="block text-[11px] font-normal text-muted">({guide.unit})</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {guide.rows.map((r, i) => (
                <tr key={i} className="odd:bg-white even:bg-ivory">
                  {r.map((cell, j) => (j === 0 ? <th key={j} scope="row" className="border border-line px-3 py-2 text-left font-medium">{cell}</th> : <td key={j} className="border border-line px-3 py-2">{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {guide.notes && <p className="text-xs leading-5 text-muted">{guide.notes}</p>}
      {guide.image && (
        <a href={guide.image} target="_blank" rel="noopener" className="block border border-line bg-white" title="Open the chart full size">
          <img src={guide.image} alt={caption ? `${caption} chart` : "Size chart"} loading="lazy" decoding="async" className="h-auto w-full" />
          <span className="block px-3 py-2 text-center text-xs text-muted">Tap to open full size</span>
        </a>
      )}
      {guide.video && (
        <div>
          <p className="mb-2 text-sm font-semibold">How to measure — video</p>
          <VideoPlayer src={guide.video} title="How to measure for your size" />
        </div>
      )}
    </div>
  );
}
