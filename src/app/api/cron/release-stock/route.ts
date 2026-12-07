import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runMaintenance } from "@/lib/maintenance";

export const maxDuration = 60;

/**
 * Daily job (vercel.json): frees abandoned stock holds and sends scheduled emails (e.g. feedback
 * requests). With CRON_SECRET set, only Vercel's signed call is accepted. Without it, Vercel's
 * cron user agent is accepted — the job is harmless to repeat, so this keeps it working out of the box.
 */
export async function GET(req: Request) {
  const secret = env.cronSecret();
  const authorised = secret
    ? req.headers.get("authorization") === `Bearer ${secret}`
    : /^vercel-cron\//.test(req.headers.get("user-agent") ?? "");
  if (!authorised) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runMaintenance());
}
