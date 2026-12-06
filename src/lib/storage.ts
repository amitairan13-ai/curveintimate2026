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
    const res = await fetch(`${base}/storage/v1/object/${bucket}/${name}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.supabaseServiceKey()}`,
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "x-upsert": "false",
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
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
