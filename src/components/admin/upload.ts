"use client";

export type Uploaded = { url: string; width: number; height: number };

/** Shrinks large phone photos in the browser before upload: faster, and stays under hosting body limits. */
async function downscale(file: File, max = 2400): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export async function uploadImage(file: File): Promise<Uploaded> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) throw new Error(`${file.name} is not an image`);
  const body = await downscale(file);
  if (body.size > 8 * 1024 * 1024) throw new Error(`${file.name} is larger than 8 MB`);
  const fd = new FormData();
  fd.append("file", body, file.name.replace(/\.[^.]+$/, "") + ".jpg");
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data as Uploaded;
      if (res.status === 401) throw Object.assign(new Error("Your session expired — please log in again in a new tab, then retry."), { fatal: true });
      if (res.status < 500) throw Object.assign(new Error(data.error ?? "Upload failed"), { fatal: true });
      lastErr = new Error(data.error ?? "Upload failed");
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      lastErr = e as Error;
    }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  throw lastErr ?? new Error("Upload failed");
}
