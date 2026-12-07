"use client";

export type Uploaded = { url: string; width: number; height: number };

/** Vercel rejects request bodies over 4.5 MB; stay safely below it. */
const MAX_UPLOAD = 4 * 1024 * 1024;
const PASS_THROUGH = /^image\/(jpeg|png|webp)$/;

async function encode(bmp: ImageBitmap, max: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
}

/**
 * Prepares a photo for upload in the browser:
 *  - small JPG/PNG/WebP files go as they are;
 *  - large ones, and formats the server can't read (e.g. iPhone HEIC, where the browser can
 *    decode it), are converted to JPEG and shrunk until they fit the hosting limit.
 */
async function prepare(file: File): Promise<Blob> {
  if (PASS_THROUGH.test(file.type) && file.size < 1.5 * 1024 * 1024) return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch {
    // The browser can't decode it (e.g. HEIC on Chrome/Windows). Send it if it's a normal format.
    if (PASS_THROUGH.test(file.type)) return file;
    throw new Error(`${file.name}: this photo format isn't supported. Please use JPG or PNG (on iPhone: Settings → Camera → Formats → Most Compatible).`);
  }
  try {
    for (const [max, q] of [[2400, 0.9], [2000, 0.85], [1600, 0.8], [1200, 0.75]] as const) {
      const blob = await encode(bmp, max, q);
      if (blob && blob.size <= MAX_UPLOAD) return PASS_THROUGH.test(file.type) && file.size <= blob.size ? file : blob;
    }
  } finally {
    bmp.close?.();
  }
  if (PASS_THROUGH.test(file.type) && file.size <= MAX_UPLOAD) return file;
  throw new Error(`${file.name} is too large. Please use a smaller photo.`);
}

export async function uploadImage(file: File): Promise<Uploaded> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) throw new Error(`${file.name} is not a photo`);
  const body = await prepare(file);
  if (body.size > MAX_UPLOAD) throw new Error(`${file.name} is too large. Please use a smaller photo.`);
  const fd = new FormData();
  const ext = body.type === "image/png" ? ".png" : body.type === "image/webp" ? ".webp" : ".jpg";
  fd.append("file", body, file.name.replace(/\.[^.]+$/, "") + ext);
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data as Uploaded;
      if (res.status === 401) throw Object.assign(new Error("Your session expired — please log in again in a new tab, then retry."), { fatal: true });
      if (res.status === 413) throw Object.assign(new Error(`${file.name} is too large. Please use a smaller photo.`), { fatal: true });
      if (res.status < 500) throw Object.assign(new Error(data.error ?? "Upload failed"), { fatal: true });
      lastErr = new Error(data.error ?? "Upload failed");
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      lastErr = e as Error;
    }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  throw lastErr ?? new Error("Upload failed — check your connection and try again.");
}

/* ---------- Videos: sent straight to storage (they're too big for our server) ---------- */

const MAX_VIDEO = 50 * 1024 * 1024;
const VIDEO_TYPE_BY_EXT: Record<string, string> = { mp4: "video/mp4", m4v: "video/x-m4v", mov: "video/quicktime", webm: "video/webm" };

export async function uploadVideo(file: File, onProgress?: (pct: number) => void): Promise<string> {
  const type = file.type || VIDEO_TYPE_BY_EXT[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";
  if (!type.startsWith("video/")) throw new Error(`${file.name} is not a video. Please choose an MP4 or MOV file.`);
  if (file.size > MAX_VIDEO) throw new Error(`${file.name} is ${(file.size / 1048576).toFixed(0)} MB — the limit is 50 MB. Trim or compress it (e.g. export at 720p), or upload to YouTube and paste the link.`);

  const res = await fetch("/api/admin/video-upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, size: file.size }) });
  const ticket = (await res.json().catch(() => ({}))) as { uploadUrl?: string; form?: boolean; publicUrl?: string; error?: string };
  if (res.status === 401) throw new Error("Your session expired — please log in again in a new tab, then retry.");
  if (!res.ok || !ticket.uploadUrl || !ticket.publicUrl) throw new Error(ticket.error ?? "Couldn't start the upload. Please try again.");

  let body: Blob | FormData = file;
  if (ticket.form) {
    const fd = new FormData();
    fd.append("cacheControl", "31536000");
    fd.append("", new Blob([file], { type }), file.name);
    body = fd;
  }
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", ticket.uploadUrl!);
    xhr.setRequestHeader("x-upsert", "false");
    if (!ticket.form) xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(
      xhr.status === 413 ? "Video is too large for storage (max 50 MB)." : `Upload failed (${xhr.status}). Please try again.`)));
    xhr.onerror = () => reject(new Error("Upload interrupted — check your connection and try again."));
    xhr.ontimeout = () => reject(new Error("Upload took too long — try a smaller video or a faster connection."));
    xhr.timeout = 15 * 60 * 1000;
    xhr.send(body);
  });
  onProgress?.(100);
  return ticket.publicUrl;
}
