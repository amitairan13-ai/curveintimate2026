import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { createSignedUpload, MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/storage";

/** Step 1 of a video upload: checks the file details and returns a one-time direct upload link. */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { type?: unknown; size?: unknown } | null;
  const type = typeof body?.type === "string" ? body.type : "";
  const size = typeof body?.size === "number" ? body.size : NaN;
  const ext = VIDEO_TYPES[type];
  if (!ext) return NextResponse.json({ error: "Please upload an MP4, MOV or WebM video." }, { status: 415 });
  if (!(size > 0)) return NextResponse.json({ error: "This video file is empty." }, { status: 400 });
  if (size > MAX_VIDEO_BYTES) {
    return NextResponse.json({ error: "Video is larger than 50 MB. Trim or compress it (e.g. export at 720p), or upload it to YouTube and paste the link." }, { status: 413 });
  }
  try {
    return NextResponse.json(await createSignedUpload("videos", ext));
  } catch (err) {
    console.error("[video-upload]", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't start the upload." }, { status: 502 });
  }
}
