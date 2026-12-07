"use server";

import { submitFeedback } from "@/lib/feedback";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export type FeedbackState = { error?: string; done?: boolean };

export async function submitFeedbackAction(_: FeedbackState, fd: FormData): Promise<FeedbackState> {
  const token = String(fd.get("token") ?? "");
  const rating = Number(fd.get("rating"));
  const fitRaw = String(fd.get("fit") ?? "");
  const fit = fitRaw === "small" || fitRaw === "right" || fitRaw === "large" ? fitRaw : null;
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 2000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Please choose a star rating." };
  if (!(await rateLimit(`feedback:${await clientIp()}`, 20, 3600))) return { error: "Too many attempts. Please try again later." };
  try {
    const ok = await submitFeedback(token, { rating, fit, comment });
    return ok ? { done: true } : { error: "This feedback link was already used or has expired." };
  } catch (err) {
    console.error("[feedback]", err);
    return { error: "Couldn't save just now. Please try again." };
  }
}
