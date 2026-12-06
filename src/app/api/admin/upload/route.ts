import { NextResponse } from "next/server";
import sharp from "sharp";
import { getAdmin } from "@/lib/auth";
import { putObject } from "@/lib/storage";

const MAX_BYTES = 8 * 1024 * 1024;

/** Accepts one photo, normalises it (orientation, size, WebP) and stores it. */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("file");
    file = f instanceof File ? f : null;
  } catch {
    return NextResponse.json({ error: "Upload was interrupted. Please try again." }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: "No file received." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Photo is too large (max 8 MB)." }, { status: 413 });

  try {
    const input = Buffer.from(await file.arrayBuffer());
    const img = sharp(input, { failOn: "error", limitInputPixels: 50_000_000 });
    const meta = await img.metadata();
    if (!meta.format || !["jpeg", "png", "webp", "avif", "heif", "gif", "tiff"].includes(meta.format)) {
      return NextResponse.json({ error: "Unsupported file. Please upload a JPG, PNG or WebP photo." }, { status: 415 });
    }
    const { data, info } = await img
      .rotate()
      .resize({ width: 1800, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const url = await putObject("products", "webp", data, "image/webp");
    return NextResponse.json({ url, width: info.width, height: info.height });
  } catch (err) {
    console.error("[upload]", err);
    const msg = err instanceof Error && /storage/i.test(err.message) ? err.message : "This file couldn't be read as an image. Try another photo.";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}
