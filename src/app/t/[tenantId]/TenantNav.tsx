"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "inbox", label: "Inbox" },
  { href: "leads", label: "Leads" },
  { href: "simulator", label: "Simulator" },
  { href: "settings", label: "Settings" },
];

export default function TenantNav({ tenantId }: { tenantId: string }) {
  const path = usePathname();
  return (
    <nav className="ml-auto flex gap-1">
      {TABS.map((t) => {
        const href = `/t/${tenantId}/${t.href}`;
        const active = path.startsWith(href);
        return (
          <Link key={t.href} href={href} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${active ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {t.label}
          </Link>
        );
      })}
      <Link href="/help" className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${path.startsWith("/help") ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}>
        Help
      </Link>
    </nav>
  );
}
