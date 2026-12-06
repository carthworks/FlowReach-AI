"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "inbox", label: "Inbox" },
  { href: "leads", label: "Leads" },
  { href: "workflows", label: "Workflows" },
  { href: "simulator", label: "Simulator" },
  { href: "settings", label: "Settings" },
];

/** Client section tabs. The Inbox tab shows how many chats wait for a person. */
export default function TenantNav({ tenantId, needsReply }: { tenantId: string; needsReply: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Client sections" className="-mb-px mt-3 flex gap-1 overflow-x-auto">
      {TABS.map((t) => {
        const href = `/t/${tenantId}/${t.href}`;
        const active = path.startsWith(href);
        return (
          <Link
            key={t.href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1.5 text-sm font-semibold transition-colors ${
              active ? "border-navy text-navy" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-navy"
            }`}
          >
            {t.label}
            {t.href === "inbox" && needsReply > 0 && (
              <span className="rounded-full bg-accent px-1.5 text-[10px] font-bold leading-4 text-white" title={`${needsReply} chats need a reply`}>
                {needsReply}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
