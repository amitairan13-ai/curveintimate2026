import "server-only";
import { after } from "next/server";
import { processOutbox } from "./email";
import { releaseExpiredReservations } from "./orders";
import { rateLimit } from "./rate-limit";

/** Background housekeeping: free abandoned stock holds, send due emails. Never throws. */
export async function runMaintenance() {
  const released = await releaseExpiredReservations().catch((e) => { console.error("[maintenance] release failed", e); return 0; });
  const email = await processOutbox(50);
  return { released, email };
}

/**
 * Runs maintenance after the current response, at most once every 5 minutes across all servers.
 * Called from admin pages, so scheduled emails go out even if the daily job isn't set up.
 */
export function maybeRunMaintenance() {
  try {
    after(async () => {
      if (await rateLimit("maintenance", 1, 300)) await runMaintenance();
    });
  } catch {
    // outside a request
  }
}
