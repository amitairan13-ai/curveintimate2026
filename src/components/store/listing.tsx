import Link from "next/link";
import { listingFacets, listProducts, SORTS, type ListingFilters } from "@/lib/catalog";
import { rupeesToPaise } from "@/lib/money";
import { ProductGrid } from "./product-card";
import { Filters } from "./filters";

type SP = Record<string, string | string[] | undefined>;
const PAGE_SIZE = 24;

function list(v: string | string[] | undefined): string[] {
  const arr = Array.isArray(v) ? v : v ? v.split(",") : [];
  return arr.map((s) => s.trim()).filter(Boolean).slice(0, 20);
}
function num(v: string | string[] | undefined): number | undefined {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? n : undefined;
}

export function parseListingParams(sp: SP): ListingFilters & { page: number } {
  const sortRaw = typeof sp.sort === "string" ? sp.sort : "featured";
  const page = Math.max(1, Math.min(500, Math.floor(num(sp.page) ?? 1)));
  const min = num(sp.min);
  const max = num(sp.max);
  return {
    q: typeof sp.q === "string" ? sp.q.slice(0, 80) : undefined,
    sizes: list(sp.size),
    colors: list(sp.color),
    minPrice: min != null ? rupeesToPaise(min) : undefined,
    maxPrice: max != null ? rupeesToPaise(max) : undefined,
    sort: (sortRaw in SORTS ? sortRaw : "featured") as ListingFilters["sort"],
    page,
  };
}

export async function Listing({ basePath, sp, categoryId }: { basePath: string; sp: SP; categoryId?: string }) {
  const f = parseListingParams(sp);
  const [{ items, total }, facets] = await Promise.all([
    listProducts({ ...f, categoryId, limit: PAGE_SIZE, offset: (f.page - 1) * PAGE_SIZE }),
    listingFacets(categoryId),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const hasFilters = Boolean(f.sizes?.length || f.colors?.length || f.minPrice != null || f.maxPrice != null);

  return (
    <div>
      <Filters facets={facets} total={total} />
      {items.length === 0 ? (
        <div className="py-24 text-center">
          <p className="font-serif text-3xl text-wine">{f.q ? `No results for “${f.q}”` : "Nothing here just yet"}</p>
          <p className="mt-3 text-muted">{hasFilters ? "Try removing a filter or two." : f.q ? "Try a different word, like “bra” or “cotton”." : "New pieces are on their way."}</p>
          <div className="mt-8 flex justify-center gap-3">
            {hasFilters && <Link href={basePath + (f.q ? `?q=${encodeURIComponent(f.q)}` : "")} className="btn-secondary">Clear filters</Link>}
            <Link href="/shop" className="btn-primary">Shop all</Link>
          </div>
        </div>
      ) : (
        <ProductGrid items={items} priorityCount={4} />
      )}
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2 text-sm">
          {f.page > 1 && <Link href={pageHref(f.page - 1)} className="btn-ghost" rel="prev">← Previous</Link>}
          <span className="px-3 text-muted">Page {f.page} of {pages}</span>
          {f.page < pages && <Link href={pageHref(f.page + 1)} className="btn-ghost" rel="next">Next →</Link>}
        </nav>
      )}
    </div>
  );
}
