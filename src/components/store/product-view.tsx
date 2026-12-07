"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { cart } from "@/components/cart/cart-store";
import { toast } from "@/components/ui/toast";
import { CloseIcon, RulerIcon } from "@/components/ui/icons";
import { discountPercent, formatINR } from "@/lib/money";
import type { ProductDetail, SizeGuide } from "@/lib/types";
import { SizeGuideTable } from "./size-guide-table";
import { VideoPlayer } from "./video-player";
import { FavouriteButton } from "./favourite-button";
import { trackEcommerce, rupees } from "@/components/analytics/track";

type Props = {
  product: Pick<ProductDetail, "id" | "slug" | "name" | "price" | "mrp" | "images" | "variants" | "fit_notes" | "model_info" | "video_url">;
  sortedSizes: string[];
  sizeGuide: SizeGuide | null;
  guideCaption?: string;
  categoryName: string | null;
  lowStockThreshold: number;
};

export function ProductView({ product, sortedSizes, sizeGuide, guideCaption, categoryName, lowStockThreshold }: Props) {
  const variants = product.variants.filter((v) => v.is_active);
  const colors = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const v of variants) if (!m.has(v.color)) m.set(v.color, v.color_hex);
    return [...m].map(([name, hex]) => ({ name, hex }));
  }, [variants]);

  const firstColorInStock = colors.find((c) => variants.some((v) => v.color === c.name && v.stock > 0))?.name ?? colors[0]?.name ?? "";
  const [color, setColor] = useState(firstColorInStock);
  const [size, setSize] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  const sizesForColor = sortedSizes.filter((s) => variants.some((v) => v.size === s && v.color === color));
  const selected = size ? variants.find((v) => v.size === size && v.color === color) ?? null : null;
  const anyStock = variants.some((v) => v.stock > 0);

  const images = useMemo(() => {
    const own = product.images.filter((i) => i.color && i.color.toLowerCase() === color.toLowerCase());
    const shared = product.images.filter((i) => !i.color);
    const list = own.length ? [...own, ...shared] : product.images;
    return list.length ? list : [];
  }, [product.images, color]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    trackEcommerce("view_item", [{ item_id: product.id, item_name: product.name, item_category: categoryName ?? undefined, price: rupees(product.price), quantity: 1 }]);
  }, [product.id, product.name, product.price, categoryName]);

  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCtaVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function add() {
    if (!selected) {
      setSizeError(true);
      document.getElementById("size-picker")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (selected.stock <= 0) return;
    const res = cart.add({
      variantId: selected.id, slug: product.slug, name: product.name, size: selected.size, color: selected.color,
      price: product.price, image: images[0]?.url ?? null,
    });
    if (!res.ok) return toast(res.message ?? "Couldn't add to bag", "error");
    setAdded(true);
    trackEcommerce("add_to_cart", [{ item_id: product.id, item_name: product.name, item_variant: `${selected.size}${selected.color ? ` / ${selected.color}` : ""}`, item_category: categoryName ?? undefined, price: rupees(product.price), quantity: 1 }]);
    toast(`Added to bag — ${product.name}, ${selected.size}`, "success");
    setTimeout(() => setAdded(false), 2000);
  }

  const off = discountPercent(product.price, product.mrp);
  const hasVideo = !!product.video_url;
  const showVideo = hasVideo && active >= images.length;
  const img = images[Math.min(active, images.length - 1)];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
      {/* Gallery */}
      <div>
        <div className="relative aspect-[3/4] overflow-hidden bg-sand">
          {showVideo ? (
            <VideoPlayer src={product.video_url} title={`${product.name} video`} fill />
          ) : img ? (
            <Image key={img.url} src={img.url} alt={img.alt || product.name} fill priority sizes="(min-width:1024px) 55vw, 100vw" className="animate-fade-in object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center font-serif text-2xl text-muted">{product.name}</div>
          )}
        </div>
        {(images.length > 1 || hasVideo) && (
          <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Product photos and video">
            {images.map((im, i) => (
              <li key={im.url + i} className="shrink-0">
                <button type="button" onClick={() => setActive(i)} aria-label={`Show photo ${i + 1}`} aria-current={!showVideo && i === active}
                  className={`relative block h-24 w-[72px] overflow-hidden bg-sand ring-offset-2 ${!showVideo && i === active ? "ring-1 ring-ink" : "opacity-80 hover:opacity-100"}`}>
                  <Image src={im.url} alt="" fill sizes="72px" className="object-cover" />
                </button>
              </li>
            ))}
            {hasVideo && (
              <li className="shrink-0">
                <button type="button" onClick={() => setActive(images.length)} aria-label="Play product video" aria-current={showVideo}
                  className={`relative flex h-24 w-[72px] flex-col items-center justify-center gap-1 overflow-hidden bg-wine text-ivory ring-offset-2 ${showVideo ? "ring-1 ring-ink" : "opacity-90 hover:opacity-100"}`}>
                  {images[0] && <Image src={images[0].url} alt="" fill sizes="72px" className="object-cover opacity-40" />}
                  <span className="relative flex size-8 items-center justify-center rounded-full bg-ivory/90 text-wine" aria-hidden>
                    <svg viewBox="0 0 24 24" className="ml-0.5 size-4" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  </span>
                  <span className="relative text-[11px] font-medium">Video</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {/* Buy box */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        {categoryName && <p className="eyebrow">{categoryName}</p>}
        <h1 className="mt-2 font-serif text-4xl leading-tight text-wine">{product.name}</h1>
        <p className="mt-4 flex items-baseline gap-3">
          <span className="text-xl font-semibold">{formatINR(product.price)}</span>
          {off > 0 && <><s className="text-muted">MRP {formatINR(product.mrp!)}</s><span className="text-sm font-medium text-plum">{off}% off</span></>}
        </p>
        <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

        {colors.length > 0 && colors.some((c) => c.name) && (
          <fieldset className="mt-8">
            <legend className="mb-3 text-sm">Colour: <span className="font-semibold capitalize">{color}</span></legend>
            <div className="flex flex-wrap gap-3">
              {colors.map((c) => {
                const out = !variants.some((v) => v.color === c.name && v.stock > 0);
                return (
                  <button key={c.name} type="button" onClick={() => { setColor(c.name); setSize(null); setActive(0); }} aria-pressed={color === c.name} aria-label={`${c.name}${out ? " (sold out)" : ""}`} title={c.name}
                    className={`relative size-10 rounded-full border-2 ${color === c.name ? "border-ink" : "border-transparent"} p-0.5`}>
                    <span className="block size-full rounded-full border border-line" style={{ background: c.hex ?? "#ccc" }} />
                    {out && <span className="absolute inset-0 m-auto h-px w-full rotate-45 bg-ink/60" />}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <fieldset className="mt-7" id="size-picker">
          <div className="mb-3 flex items-center justify-between">
            <legend className="text-sm">Size{selected ? <>: <span className="font-semibold">{selected.size}</span></> : ""}</legend>
            <button type="button" onClick={() => setGuideOpen(true)} className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4 hover:text-plum">
              <RulerIcon className="size-4" /> Size guide
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {sizesForColor.map((s) => {
              const v = variants.find((x) => x.size === s && x.color === color);
              const out = !v || v.stock <= 0;
              return (
                <button key={s} type="button" disabled={out} onClick={() => { setSize(s); setSizeError(false); }} aria-pressed={size === s} aria-label={`${s}${out ? ", sold out" : ""}`}
                  className={`min-h-12 border text-sm transition-colors ${size === s ? "border-ink bg-ink text-white" : out ? "cursor-not-allowed border-line bg-sand/40 text-muted line-through" : "border-line bg-white hover:border-ink"}`}>
                  {s}
                </button>
              );
            })}
          </div>
          {sizeError && <p className="field-error" role="alert">Please choose a size.</p>}
          {selected && selected.stock > 0 && selected.stock <= lowStockThreshold && (
            <p className="mt-2 text-sm text-plum">Only {selected.stock} left in this size</p>
          )}
        </fieldset>

        {product.fit_notes && <p className="mt-5 bg-sand/60 px-4 py-3 text-sm leading-6"><span className="font-semibold">Fit: </span>{product.fit_notes}</p>}

        <div className="mt-6 flex gap-2">
          <button ref={ctaRef} type="button" onClick={add} disabled={!anyStock || (selected !== null && selected.stock <= 0)} className="btn-primary flex-1">
            {!anyStock ? "Sold out" : added ? "Added ✓" : "Add to bag"}
          </button>
          <FavouriteButton item={{ productId: product.id, slug: product.slug, name: product.name, image: product.images[0]?.url ?? null, price: product.price }} />
        </div>
        {added && <Link href="/bag" className="mt-3 block text-center text-sm underline underline-offset-4">View bag &amp; checkout</Link>}
        {product.model_info && <p className="mt-4 text-xs text-muted">{product.model_info}</p>}
      </div>

      {/* Sticky mobile CTA mirrors the main button once it scrolls away */}
      {!ctaVisible && anyStock && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ivory/95 p-3 backdrop-blur lg:hidden">
          <button type="button" onClick={add} className="btn-primary w-full">{selected ? `Add to bag · ${selected.size}` : "Select size"}</button>
        </div>
      )}

      {guideOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="sg-title" className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-ink/40" onClick={() => setGuideOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setGuideOpen(false)}>
          <div className="h-full w-full max-w-lg animate-slide-in overflow-y-auto bg-ivory p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between">
              <h2 id="sg-title" className="font-serif text-3xl text-wine">Size guide</h2>
              <button type="button" autoFocus onClick={() => setGuideOpen(false)} className="inline-flex size-11 items-center justify-center" aria-label="Close size guide"><CloseIcon /></button>
            </div>
            {sizeGuide ? <SizeGuideTable guide={sizeGuide} caption={guideCaption} />
              : <p className="text-sm text-muted">Size chart for this product is coming soon. Please see our general fit guide.</p>}
            <h3 className="mt-8 font-semibold">How to measure</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6">
              <li><b>Underbust:</b> wrap a soft tape snugly around your ribcage, right under your bust.</li>
              <li><b>Bust:</b> measure loosely around the fullest part of your bust, keeping the tape level.</li>
              <li><b>Hips:</b> measure around the fullest part of your hips.</li>
            </ol>
            <p className="mt-4 text-xs text-muted">Between sizes? Size up for comfort. Charts are a guide — fit varies by style and body.</p>
            <Link href="/size-guide" className="btn-secondary mt-6 w-full">Full fit guide</Link>
          </div>
        </div>
      )}
    </div>
  );
}
