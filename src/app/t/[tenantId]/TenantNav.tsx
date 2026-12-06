"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "inbox", label: "Inbox", short: "Inbox", icon: "💬" },
  { href: "leads", label: "Leads", short: "Leads", icon: "🎯" },
  { href: "workflows", label: "Workflows", short: "Flows", icon: "⚡" },
  { href: "simulator", label: "Simulator", short: "Test", icon: "📱" },
  { href: "settings", label: "Settings", short: "Settings", icon: "⚙" },
];

/**
 * Client section tabs: desktop underline bar + mobile thumb-zone bottom bar with safe-area padding.
 */
export default function TenantNav({ tenantId, needsReply }: { tenantId: string; needsReply: number }) {
  const path = usePathname();
  return (
    <>
      <nav aria-label="Client sections" className="-mb-px mt-3 hidden gap-1 overflow-x-auto md:flex">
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

      {/* Mobile thumb-zone bottom bar */}
      <nav
        aria-label="Mobile client navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(13,32,64,0.06)] backdrop-blur-md md:hidden"
      >
        {TABS.map((t) => {
          const href = `/t/${tenantId}/${t.href}`;
          const active = path.startsWith(href);
          return (
            <Link
              key={t.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all duration-150 active:scale-90 ${
                active ? "bg-sky-50 text-navy" : "text-slate-500 hover:text-navy"
              }`}
            >
              <span aria-hidden="true" className="text-base leading-none">
                {t.icon}
              </span>
              <span>{t.short}</span>
              {t.href === "inbox" && needsReply > 0 && (
                <span className="absolute -right-0.5 top-0 rounded-full bg-accent px-1 text-[9px] font-bold leading-3.5 text-white">
                  {needsReply}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
