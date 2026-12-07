"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Dashboard"],
  ["/admin/products", "Products"],
  ["/admin/categories", "Categories"],
  ["/admin/orders", "Orders"],
  ["/admin/customers", "Customers"],
  ["/admin/size-chart", "Size chart"],
  ["/admin/pages", "Pages"],
  ["/admin/settings", "Settings"],
  ["/admin/account", "Account"],
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="overflow-x-auto px-3 pb-3 lg:pb-4">
      <ul className="flex gap-1 lg:flex-col">
        {LINKS.map(([href, label]) => {
          const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`block whitespace-nowrap rounded px-3 py-2 text-sm ${active ? "bg-white/15 font-medium text-white" : "text-ivory/80 hover:bg-white/10"}`}>{label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
