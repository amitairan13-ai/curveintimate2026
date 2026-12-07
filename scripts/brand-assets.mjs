// Builds every logo file the site uses from the two originals in assets/brand/.
// Run after replacing the originals:  node scripts/brand-assets.mjs
//
// "Enhancement" here means: stray semi-transparent specks removed, edges kept crisp by
// resizing straight from the full-resolution original (Lanczos) with a light sharpen for
// small sizes, and each file exported at the exact pixel sizes it is shown at (incl. retina).
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

const SRC = "assets/brand/logo-source.webp"; // gold logo, transparent background
const MARK_BOTTOM = 1793; // last row of the C + "Curve" before the INTIMATE line
const WINE = "#35171d";

mkdirSync("public/brand", { recursive: true });

/** Original with near-invisible specks (alpha < 10) cleared, so edges and the trim are clean. */
async function cleaned(region) {
  const base = region ? sharp(SRC).extract(region) : sharp(SRC);
  const { data, info } = await base.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) if (data[i] < 10) data[i] = 0;
  return sharp(data, { raw: info }).trim({ threshold: 0 }).png().toBuffer();
}

const meta = await sharp(SRC).metadata();
const full = await cleaned();
const mark = await cleaned({ left: 0, top: 0, width: meta.width, height: MARK_BOTTOM });

const resize = (buf, opts, small) => {
  let p = sharp(buf).resize({ kernel: "lanczos3", fit: "inside", ...opts });
  if (small) p = p.sharpen({ sigma: 0.5 });
  return p;
};

// Full logo (footer, login screens): 2× and 3× of its largest display size.
for (const h of [320, 480]) {
  await resize(full, { height: h }).png({ compressionLevel: 9, palette: false }).toFile(`public/brand/logo-${h}.png`);
}
await resize(full, { height: 480 }).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile("public/brand/logo.webp");

// The C mark alone (header): shown ~44px tall, so 88/132 for retina.
for (const h of [88, 132, 264]) {
  await resize(mark, { height: h }, h < 200).png({ compressionLevel: 9 }).toFile(`public/brand/mark-${h}.png`);
}

/**
 * Deeper-gold version for light (ivory/white) backgrounds, where the original's pale highlights
 * disappear. Keeps the gradient: lightness is compressed into a darker band and pale areas get
 * gold saturation back. Hue is preserved.
 */
async function forLightBackground(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 38 / 360, sat = 0;
    if (d > 0.02) {
      sat = d / (1 - Math.abs(2 * l - 1));
      h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    const L = 0.36 + (l - 0.5) * 0.4; // copper (~0.5) → 0.36, highlight (~0.97) → 0.55
    const S = Math.max(sat, 0.6);
    const c = (1 - Math.abs(2 * L - 1)) * S;
    const f = (n) => { const k = (n + h * 12) % 12; return L - (c / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    data[i] = Math.round(f(0) * 255); data[i + 1] = Math.round(f(8) * 255); data[i + 2] = Math.round(f(4) * 255);
  }
  return sharp(data, { raw: info }).png().toBuffer();
}
const markLight = await forLightBackground(mark);
for (const h of [88, 132, 264]) {
  await resize(markLight, { height: h }, h < 200).png({ compressionLevel: 9 }).toFile(`public/brand/mark-light-bg-${h}.png`);
}

/** The mark centred on a burgundy tile with a soft satin highlight. */
async function tile(size, { radius = 0, pad = 0.16 } = {}) {
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><radialGradient id="g" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#5a1f2b"/><stop offset="1" stop-color="${WINE}"/></radialGradient></defs>
    <rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/></svg>`);
  const inner = Math.round(size * (1 - pad * 2));
  const m = await resize(mark, { width: inner, height: inner }, size <= 64).png().toBuffer();
  return sharp(bg).composite([{ input: m, gravity: "center" }]).png({ compressionLevel: 9 });
}

// Browser tab + home-screen icons (Next.js picks these up from src/app automatically).
await (await tile(512, { radius: 96 })).toFile("src/app/icon.png");
await (await tile(180, { pad: 0.14 })).toFile("src/app/apple-icon.png"); // iOS rounds corners itself

// favicon.ico with 16/32/48 PNG images inside (ICO allows PNG payloads).
const icoSizes = [16, 32, 48];
const pngs = await Promise.all(icoSizes.map(async (s) => (await tile(s, { radius: Math.round(s * 0.18), pad: 0.1 })).toBuffer()));
const header = Buffer.alloc(6 + 16 * pngs.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach((png, i) => {
  const e = 6 + i * 16, s = icoSizes[i];
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([header, ...pngs]));

// Link preview image (WhatsApp, Instagram, Facebook): burgundy satin-style background + full logo, 1200×630.
// (Drawn, not cropped from the photo, which has the logo baked in and would show a ghost copy.)
const satin = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <radialGradient id="base" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#4a1a25"/><stop offset="1" stop-color="#1a0709"/></radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7a3443" stop-opacity="0"/><stop offset=".3" stop-color="#7a3443" stop-opacity=".35"/>
      <stop offset=".45" stop-color="#7a3443" stop-opacity="0"/><stop offset=".65" stop-color="#7a3443" stop-opacity=".25"/>
      <stop offset=".8" stop-color="#7a3443" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#base)"/><rect width="1200" height="630" fill="url(#sheen)"/></svg>`);
const ogLogo = await resize(full, { height: 500 }).png().toBuffer();
await sharp(satin).composite([{ input: ogLogo, gravity: "center" }]).jpeg({ quality: 90, mozjpeg: true }).toFile("src/app/opengraph-image.jpg");

console.log("Brand assets written to public/brand and src/app.");
