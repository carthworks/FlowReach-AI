import Link from "next/link";
import type { User } from "@/db/schema";
import { logout } from "@/app/login/actions";
import Brand from "./Brand";
import MainNav from "./MainNav";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "U";
}

/** The one top bar used on every signed-in page (and on Help when signed out). */
export default function AppHeader({ user }: { user: User | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
        <Link href={user ? "/dashboard" : "/login"} aria-label="FlowReach AI home" className="shrink-0">
          <Brand />
        </Link>
        {user && <MainNav />}

        <div className="ml-auto">
          {user ? (
            <details className="group relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-black text-white">
                  {initials(user.name)}
                </span>
                <span className="hidden text-left leading-tight md:block">
                  <span className="block text-sm font-semibold text-navy">{user.name}</span>
                  <span className="block text-[11px] text-slate-500">{user.isAgencyAdmin ? "Agency admin" : "Client team"}</span>
                </span>
                <span aria-hidden="true" className="text-xs text-slate-400 transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                <div className="border-b border-slate-100 px-3 pb-2 pt-1">
                  <p className="truncate text-sm font-semibold text-navy">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>
                <Link href="/dashboard" className="mt-1 block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">Clients</Link>
                <Link href="/help" className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">Help &amp; guides</Link>
                <form action={logout}>
                  <button className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50">Sign out</button>
                </form>
              </div>
            </details>
          ) : (
            <Link href="/login" className="btn-primary">Sign in</Link>
          )}
        </div>
      </div>
    </header>
  );
}
