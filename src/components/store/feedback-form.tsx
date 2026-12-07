"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { submitFeedbackAction } from "@/app/(store)/feedback/actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : "Send feedback"}</button>;
}

const LABELS = ["", "Poor", "Not great", "Okay", "Good", "Love it"];

export function FeedbackForm({ token }: { token: string }) {
  const [state, action] = useActionState(submitFeedbackAction, {});
  const [rating, setRating] = useState(0);
  if (state.done) {
    return (
      <div className="mt-8 bg-white p-6 text-center">
        <p className="font-serif text-3xl text-wine">Thank you ♥</p>
        <p className="mt-2 text-muted">Your feedback helps us make every piece better.</p>
        <Link href="/shop" className="btn-primary mt-6">Continue shopping</Link>
      </div>
    );
  }
  return (
    <form action={action} className="mt-8 space-y-7 bg-white p-6 sm:p-8">
      <input type="hidden" name="token" value={token} />
      <fieldset>
        <legend className="text-sm font-semibold">Overall, how happy are you?</legend>
        <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} className="peer sr-only" checked={rating === n} onChange={() => setRating(n)} />
              <span aria-label={`${n} star${n > 1 ? "s" : ""} — ${LABELS[n]}`} className={`block text-4xl leading-none transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-plum ${n <= rating ? "text-plum" : "text-line hover:text-rose"}`}>★</span>
            </label>
          ))}
        </div>
        <p className="mt-1 h-5 text-sm text-muted">{LABELS[rating]}</p>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">How was the fit?</legend>
        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          {[["small", "Too small"], ["right", "Just right"], ["large", "Too big"]].map(([v, l]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="fit" value={v} className="peer sr-only" />
              <span className="block border border-line px-2 py-3 text-center peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-plum">{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="fb-comment" className="text-sm font-semibold">Anything else? <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="fb-comment" name="comment" rows={4} maxLength={2000} className="input mt-2" placeholder="Comfort, fabric, delivery…" />
      </div>
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      <Submit />
    </form>
  );
}
