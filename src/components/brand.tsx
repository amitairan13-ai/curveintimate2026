/* eslint-disable @next/next/no-img-element -- small static brand files, pre-sized by scripts/brand-assets.mjs */

/**
 * The gold C + "Curve" mark. `size` is the rendered height in px.
 * `on="light"` (default) uses the deeper-gold version that stays readable on ivory/white;
 * `on="dark"` uses the original gold for wine backgrounds.
 */
export function BrandMark({ size = 44, on = "light", className = "" }: { size?: number; on?: "light" | "dark"; className?: string }) {
  const f = on === "light" ? "mark-light-bg" : "mark";
  return (
    <img
      src={`/brand/${f}-132.png`}
      srcSet={`/brand/${f}-88.png 1x, /brand/${f}-132.png 1.5x, /brand/${f}-264.png 3x`}
      width={Math.round(size * (219 / 264))}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="async"
      className={`shrink-0 select-none ${className}`}
      draggable={false}
    />
  );
}

/** Full gold logo (mark + INTIMATE). Made for dark (wine) backgrounds. `height` in px. */
export function BrandLogo({ height = 120, alt, className = "" }: { height?: number; alt: string; className?: string }) {
  return (
    <picture>
      <source type="image/webp" srcSet="/brand/logo.webp" />
      <img
        src="/brand/logo-320.png"
        srcSet="/brand/logo-320.png 1x, /brand/logo-480.png 2x"
        width={Math.round(height * (356 / 480))}
        height={height}
        alt={alt}
        decoding="async"
        className={`select-none ${className}`}
        draggable={false}
      />
    </picture>
  );
}
