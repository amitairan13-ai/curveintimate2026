"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { CONSENT_KEY } from "./track";

const noop = () => () => {};

/** Asks once for analytics cookies; the choice is remembered on this device. */
export function ConsentBanner() {
  // Undecided on this device? (Server render and blocked storage: hidden, consent stays denied.)
  const undecided = useSyncExternalStore(noop, () => { try { return !localStorage.getItem(CONSENT_KEY); } catch { return false; } }, () => false);
  const [dismissed, setDismissed] = useState(false);
  const show = undecided && !dismissed;
  function choose(granted: boolean) {
    try { localStorage.setItem(CONSENT_KEY, granted ? "granted" : "denied"); } catch { /* ignore */ }
    try { window.gtag?.("consent", "update", { analytics_storage: granted ? "granted" : "denied" }); } catch { /* ignore */ }
    setDismissed(true);
  }
  if (!show) return null;
  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie choice" className="fixed inset-x-3 bottom-3 z-[45] mx-auto max-w-xl animate-fade-in rounded-md border border-line bg-white p-4 shadow-xl sm:inset-x-6">
      <p className="text-sm leading-6">We use analytics cookies to understand how our shop is used and make it better. No ads, and we never sell your data. <Link href="/pages/privacy" className="underline">Privacy policy</Link></p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose(true)} className="btn-primary !min-h-10 flex-1 !py-2">Accept</button>
        <button type="button" onClick={() => choose(false)} className="btn-secondary !min-h-10 flex-1 !py-2">Decline</button>
      </div>
    </div>
  );
}
