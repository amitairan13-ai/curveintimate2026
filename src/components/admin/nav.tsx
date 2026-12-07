"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Dashboard"],
  ["/admin/alerts", "Alerts"],
  ["/admin/products", "Products"],
  ["/admin/categories", "Categories"],
  ["/admin/orders", "Orders"],
  ["/admin/customers", "Customers"],
  ["/admin/favourites", "Favourites"],
  ["/admin/subscribers", "Subscribers"],
  ["/admin/feedback", "Feedback"],
  ["/admin/size-chart", "Size chart"],
  ["/admin/pages", "Pages"],
  ["/admin/settings", "Settings"],
  ["/admin/team", "Team"],
  ["/admin/account", "Account"],
] as const;

const OWNER_ONLY = new Set(["/admin/settings", "/admin/team"]);

export function AdminNav({ unread = 0, owner = true }: { unread?: number; owner?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="overflow-x-auto px-3 pb-3 lg:pb-4">
      <ul className="flex gap-1 lg:flex-col">
        {LINKS.filter(([href]) => owner || !OWNER_ONLY.has(href)).map(([href, label]) => {
          const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`block whitespace-nowrap rounded px-3 py-2 text-sm ${active ? "bg-white/15 font-medium text-white" : "text-ivory/80 hover:bg-white/10"}`}>
                {label}
                {href === "/admin/alerts" && unread > 0 && <span className="ml-2 rounded-full bg-rose px-1.5 py-0.5 text-[10px] font-semibold text-white" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
