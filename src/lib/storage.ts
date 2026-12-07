import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { env } from "./env";

/**
 * Image storage with two drivers:
 *  - Supabase Storage (production): set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. Bucket must be public.
 *  - Local disk (development / single-server hosting): files served by /media/[...path].
 */
export function storageDriver(): "supabase" | "local" {
  return env.supabaseUrl() && env.supabaseServiceKey() ? "supabase" : "local";
}

export async function putObject(folder: string, ext: string, body: Buffer, contentType: string): Promise<string> {
  const now = new Date();
  const name = `${folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;

  if (storageDriver() === "supabase") {
    const base = env.supabaseUrl()!;
    const bucket = env.supabaseBucket();
    const key = env.supabaseServiceKey()!;
    const upload = () =>
      fetch(`${base}/storage/v1/object/${bucket}/${name}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
          "x-upsert": "false",
        },
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(30_000),
      });
    let res = await upload();
    let text = res.ok ? "" : await res.text().catch(() => "");
    if (!res.ok && /bucket not found/i.test(text)) {
      // First upload on a fresh Supabase project: create the public bucket, then retry once.
      await fetch(`${base}/storage/v1/bucket`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ id: bucket, name: bucket, public: true }),
        signal: AbortSignal.timeout(15_000),
      }).catch(() => undefined);
      res = await upload();
      text = res.ok ? "" : await res.text().catch(() => "");
    }
    if (!res.ok) {
      if (res.status === 401 || res.status === 403 || /invalid|jwt|signature/i.test(text)) {
        throw new Error("Photo storage rejected the key. Check SUPABASE_SERVICE_ROLE_KEY in Vercel (use the service_role / secret key from the same Supabase project).");
      }
      throw new Error(`Storage upload failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return `${base}/storage/v1/object/public/${bucket}/${name}`;
  }

  if (process.env.VERCEL) {
    throw new Error("Image storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  const file = path.join(/*turbopackIgnore: true*/ localRoot(), name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
  return `/media/${name}`;
}

export function localRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.uploadDir());
}

/** Reads a locally stored file, refusing any path that escapes the upload directory. */
export async function readLocalObject(parts: string[]): Promise<Buffer | null> {
  const root = localRoot();
  const file = path.resolve(/*turbopackIgnore: true*/ root, ...parts);
  if (!file.startsWith(root + path.sep)) return null;
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}

/* ---------- Large files (videos): the browser uploads straight to storage ---------- */

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // Supabase free-plan limit per file
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/x-m4v": "m4v" };

function objectName(folder: string, ext: string) {
  const now = new Date();
  return `${folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
}

export type SignedUpload = { uploadUrl: string; method: "PUT"; form: boolean; publicUrl: string };

/**
 * A one-time upload link so big files skip our server (Vercel caps request bodies at 4.5 MB).
 * Supabase: a signed upload URL, valid 2 hours. Local dev: our own PUT endpoint.
 */
export async function createSignedUpload(folder: string, ext: string): Promise<SignedUpload> {
  const name = objectName(folder, ext);
  if (storageDriver() === "supabase") {
    const base = env.supabaseUrl()!;
    const bucket = env.supabaseBucket();
    const key = env.supabaseServiceKey()!;
    const sign = () =>
      fetch(`${base}/storage/v1/object/upload/sign/${bucket}/${name}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(15_000),
      });
    let res = await sign();
    let text = res.ok ? "" : await res.text().catch(() => "");
    if (!res.ok && /bucket not found/i.test(text)) {
      await fetch(`${base}/storage/v1/bucket`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ id: bucket, name: bucket, public: true }),
        signal: AbortSignal.timeout(15_000),
      }).catch(() => undefined);
      res = await sign();
      text = res.ok ? "" : await res.text().catch(() => "");
    }
    if (!res.ok) {
      if (res.status === 401 || res.status === 403 || /invalid|jwt|signature/i.test(text)) {
        throw new Error("Storage rejected the key. Check SUPABASE_SERVICE_ROLE_KEY in Vercel.");
      }
      throw new Error(`Storage couldn't prepare the upload (${res.status}).`);
    }
    const data = (await res.json().catch(() => ({}))) as { url?: string };
    if (!data.url) throw new Error("Storage couldn't prepare the upload. Please try again.");
    return { uploadUrl: `${base}/storage/v1${data.url}`, method: "PUT", form: true, publicUrl: `${base}/storage/v1/object/public/${bucket}/${name}` };
  }
  if (process.env.VERCEL) throw new Error("Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  return { uploadUrl: `/api/admin/video-upload/local?name=${encodeURIComponent(name)}`, method: "PUT", form: false, publicUrl: `/media/${name}` };
}

/** Local dev only: saves a PUT body under the upload folder. `name` must come from createSignedUpload. */
export async function writeLocalObject(name: string, body: Uint8Array) {
  if (!/^[a-z]+\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(name)) throw new Error("Bad name");
  const file = path.join(/*turbopackIgnore: true*/ localRoot(), name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}
