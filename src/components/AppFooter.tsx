import Link from "next/link";
import pkg from "../../package.json";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/dashboard", label: "Clients" },
      { href: "/help#how-it-works", label: "How it works" },
      { href: "/help#workflow", label: "Lead Reply workflow" },
    ],
  },
  {
    title: "Guides",
    links: [
      { href: "/help#quick-start", label: "Quick start" },
      { href: "/help#go-live", label: "Go live with Meta" },
      { href: "/help#rules", label: "Troubleshooting" },
    ],
  },
];

/** Shared footer, shown on every page. */
export default function AppFooter() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-16">
        <div className="max-w-sm">
          <p className="text-sm font-black text-navy">
            FlowReach AI <span className="font-semibold text-accent">by MIN MURASU</span>
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            WhatsApp workflow automation for growing businesses: instant replies, follow-ups, lead tracking and a shared
            team inbox, on the official Meta WhatsApp Cloud API.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{col.title}</p>
            <ul className="mt-2 space-y-1.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-slate-600 hover:text-brand">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <p>© {new Date().getFullYear()} MIN MURASU Digital Marketing &amp; AI Automation</p>
          <p className="flex items-center gap-3">
            <a href="https://www.minmurasu.digital" target="_blank" rel="noreferrer" className="hover:text-brand">minmurasu.digital</a>
            <span aria-hidden="true">·</span>
            <span>v{pkg.version}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
