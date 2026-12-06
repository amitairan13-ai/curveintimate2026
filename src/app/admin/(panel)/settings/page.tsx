import { SettingsForm } from "@/components/admin/settings-form";
import { razorpayEnabled } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { storageDriver } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  return <SettingsForm initial={await getSettings()} razorpay={razorpayEnabled()} storage={storageDriver()} />;
}
