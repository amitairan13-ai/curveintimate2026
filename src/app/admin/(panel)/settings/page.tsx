import { SettingsForm } from "@/components/admin/settings-form";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { env, razorpayEnabled } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { storageDriver } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireOwner();
  const [settings, [q]] = await Promise.all([
    getSettings(),
    sql()<{ pending: number; failed: number }[]>`SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending, count(*) FILTER (WHERE status = 'failed')::int AS failed FROM email_outbox`
      .catch(() => [{ pending: 0, failed: 0 }]),
  ]);
  const from = env.emailFrom() ?? "";
  return (
    <SettingsForm initial={settings} razorpay={razorpayEnabled()} storage={storageDriver()}
      status={{ email: emailConfigured(), emailFrom: from.replace(/^.*<([^>]+)>.*$/, "$1"), gaFromEnv: !!env.gaId(), cronSecret: !!env.cronSecret(), outboxPending: q.pending, outboxFailed: q.failed }} />
  );
}
