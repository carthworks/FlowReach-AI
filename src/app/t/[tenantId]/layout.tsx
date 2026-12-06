import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import AppHeader from "@/components/AppHeader";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { leads } from "@/db/schema";
import TenantNav from "./TenantNav";

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const { user, tenant } = await requireTenant(tenantId);
  const [waiting] = await db
    .select({ n: count() })
    .from(leads)
    .where(and(eq(leads.tenantId, tenant.id), eq(leads.status, "handover")));
  const live = tenant.waAccount?.mode === "live";

  return (
    <>
      <AppHeader user={user} />
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
          <nav aria-label="Breadcrumb" className="text-xs text-slate-500">
            <Link href="/dashboard" className="hover:text-brand">Clients</Link>
            <span className="mx-1.5 text-slate-300">/</span>
            <span className="text-slate-700">{tenant.name}</span>
          </nav>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl font-black text-navy">{tenant.name}</h1>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${live ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
              {live ? "Live" : "Mock mode"}
            </span>
            <span className="text-xs text-slate-500">
              {[tenant.industry, live ? (tenant.waAccount?.displayPhone ?? tenant.waAccount?.phoneNumberId) : "No real WhatsApp messages are sent"]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <TenantNav tenantId={tenant.id} needsReply={waiting?.n ?? 0} />
        </div>
      </div>
      <main className="mx-auto max-w-7xl p-4 pb-24 sm:p-6 md:pb-6">{children}</main>
    </>
  );
}
