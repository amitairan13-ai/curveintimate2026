import type { OrderStatus } from "@/lib/types";

const TONE: Record<string, string> = {
  pending_payment: "bg-gray-100 text-gray-700",
  placed: "bg-amber-100 text-amber-900",
  confirmed: "bg-amber-100 text-amber-900",
  packed: "bg-sky-100 text-sky-900",
  shipped: "bg-indigo-100 text-indigo-900",
  delivered: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-gray-200 text-gray-600",
  return_requested: "bg-orange-100 text-orange-900",
  returned: "bg-gray-200 text-gray-700",
  refunded: "bg-gray-200 text-gray-700",
  payment_review: "bg-red-100 text-red-800",
  published: "bg-emerald-100 text-emerald-900",
  draft: "bg-gray-100 text-gray-700",
  archived: "bg-gray-200 text-gray-500",
};

export function StatusBadge({ status, label }: { status: OrderStatus | "published" | "draft" | "archived"; label?: string }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status] ?? "bg-gray-100"}`}>{label ?? status}</span>;
}
