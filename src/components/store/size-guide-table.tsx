import type { SizeGuide } from "@/lib/types";

export function SizeGuideTable({ guide, caption }: { guide: SizeGuide; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-sm">
        {caption && <caption className="mb-2 text-left text-xs text-muted">{caption} (measurements in {guide.unit})</caption>}
        <thead>
          <tr className="bg-sand">{guide.columns.map((c, i) => <th key={i} scope="col" className="border border-line px-3 py-2 text-left font-semibold">{c}</th>)}</tr>
        </thead>
        <tbody>
          {guide.rows.map((r, i) => (
            <tr key={i} className="odd:bg-white even:bg-ivory">
              {r.map((cell, j) => (j === 0 ? <th key={j} scope="row" className="border border-line px-3 py-2 text-left font-medium">{cell}</th> : <td key={j} className="border border-line px-3 py-2">{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
      {guide.notes && <p className="mt-3 text-xs leading-5 text-muted">{guide.notes}</p>}
    </div>
  );
}
