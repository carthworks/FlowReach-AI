"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/dashboard", label: "Clients", match: (p: string) => p === "/dashboard" || p.startsWith("/t/") },
  { href: "/help", label: "Help", match: (p: string) => p.startsWith("/help") },
];

/** Primary navigation in the top bar. "Clients" stays active inside any client. */
export default function MainNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {ITEMS.map((item) => {
        const active = item.match(path);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              active ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100 hover:text-navy"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
