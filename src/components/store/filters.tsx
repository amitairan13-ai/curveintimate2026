"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { CloseIcon } from "@/components/ui/icons";

const SORTS: [string, string][] = [["featured", "Featured"], ["newest", "Newest"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]];
const PRICES: [string, string, string][] = [["", "500", "Under ₹500"], ["500", "1000", "₹500 – ₹1,000"], ["1000", "2000", "₹1,000 – ₹2,000"], ["2000", "", "Over ₹2,000"]];

export function Filters({ facets, total }: { facets: { sizes: string[]; colors: { name: string; hex: string | null }[] }; total: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);

  const sizes = (sp.get("size") ?? "").split(",").filter(Boolean);
  const colors = (sp.get("color") ?? "").split(",").filter(Boolean);
  const min = sp.get("min") ?? "";
  const max = sp.get("max") ?? "";

  function update(mut: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(sp.toString());
    mut(p);
    p.delete("page");
    const qs = p.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }
  const toggle = (key: "size" | "color", value: string) =>
    update((p) => {
      const cur = (p.get(key) ?? "").split(",").filter(Boolean);
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      if (next.length) p.set(key, next.join(","));
      else p.delete(key);
    });
  const setPrice = (lo: string, hi: string) =>
    update((p) => {
      const same = min === lo && max === hi;
      p.delete("min"); p.delete("max");
      if (!same) { if (lo) p.set("min", lo); if (hi) p.set("max", hi); }
    });

  const chips = [
    ...sizes.map((s) => ({ label: `Size ${s}`, clear: () => toggle("size", s) })),
    ...colors.map((c) => ({ label: c, clear: () => toggle("color", c) })),
    ...(min || max ? [{ label: min && max ? `₹${min}–₹${max}` : min ? `Over ₹${min}` : `Under ₹${max}`, clear: () => setPrice(min, max) }] : []),
  ];

  const panel = (
    <div className="space-y-8">
      {facets.sizes.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-xs font-semibold uppercase tracking-widest">Size <span className="font-normal normal-case tracking-normal text-muted">(in stock)</span></legend>
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <button key={s} type="button" onClick={() => toggle("size", s)} aria-pressed={sizes.includes(s)}
                className={`min-h-10 min-w-12 border px-3 text-sm transition-colors ${sizes.includes(s) ? "border-plum bg-plum text-white" : "border-line bg-white hover:border-ink"}`}>{s}</button>
            ))}
          </div>
        </fieldset>
      )}
      {facets.colors.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-xs font-semibold uppercase tracking-widest">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => (
              <button key={c.name} type="button" onClick={() => toggle("color", c.name)} aria-pressed={colors.includes(c.name)}
                className={`inline-flex min-h-10 items-center gap-2 border px-3 text-sm capitalize ${colors.includes(c.name) ? "border-plum ring-1 ring-plum" : "border-line bg-white hover:border-ink"}`}>
                <span className="size-4 rounded-full border border-line" style={{ background: c.hex ?? "#ccc" }} />{c.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-3 text-xs font-semibold uppercase tracking-widest">Price</legend>
        <div className="flex flex-wrap gap-2">
          {PRICES.map(([lo, hi, label]) => {
            const active = min === lo && max === hi;
            return (
              <button key={label} type="button" onClick={() => setPrice(lo, hi)} aria-pressed={active}
                className={`min-h-10 border px-3 text-sm ${active ? "border-plum bg-plum text-white" : "border-line bg-white hover:border-ink"}`}>{label}</button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );

  return (
    <div className={`mb-8 transition-opacity ${pending ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between gap-4 border-y border-line py-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="btn-ghost -ml-3" aria-expanded={open}>
          Filter{chips.length ? ` (${chips.length})` : ""}
        </button>
        <p className="hidden text-sm text-muted sm:block" aria-live="polite">{total} {total === 1 ? "product" : "products"}</p>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Sort</span>
          <select value={sp.get("sort") ?? "featured"} onChange={(e) => update((p) => (e.target.value === "featured" ? p.delete("sort") : p.set("sort", e.target.value)))}
            className="min-h-10 border-0 bg-transparent pr-6 text-sm font-medium focus:ring-0">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.clear} className="inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-xs capitalize hover:bg-line">
              {c.label}<CloseIcon className="size-3" /><span className="sr-only">Remove filter</span>
            </button>
          ))}
          <button type="button" onClick={() => update((p) => { p.delete("size"); p.delete("color"); p.delete("min"); p.delete("max"); })} className="text-xs underline underline-offset-2">Clear all</button>
        </div>
      )}
      {open && <div className="mt-4 animate-fade-in border-b border-line pb-6">{panel}</div>}
    </div>
  );
}
