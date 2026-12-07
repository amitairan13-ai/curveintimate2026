import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { MAX_VIDEO_BYTES, storageDriver, writeLocalObject } from "@/lib/storage";

/** Local development only: receives the video body that would go to Supabase in production. */
export async function PUT(req: Request) {
  if (process.env.VERCEL || storageDriver() !== "local") return NextResponse.json({ error: "Not available" }, { status: 404 });
  if (!(await getAdmin())) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX_VIDEO_BYTES) return NextResponse.json({ error: "Bad size" }, { status: 413 });
  try {
    await writeLocalObject(name, buf);
  } catch {
    return NextResponse.json({ error: "Bad name" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
