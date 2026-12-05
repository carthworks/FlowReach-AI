import Link from "next/link";
import Brand from "@/components/Brand";
import { requireTenant } from "@/lib/auth";
import TenantNav from "./TenantNav";

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const { tenant } = await requireTenant(tenantId);
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6 px-6 py-3">
          <Link href="/dashboard"><Brand /></Link>
          <div className="border-l border-slate-200 pl-6">
            <p className="text-sm font-bold text-navy">{tenant.name}</p>
            <p className="text-[11px] text-slate-500">{tenant.waAccount?.mode === "live" ? `Live · ${tenant.waAccount.displayPhone ?? tenant.waAccount.phoneNumberId}` : "Mock mode — no real WhatsApp messages are sent"}</p>
          </div>
          <TenantNav tenantId={tenant.id} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-6">{children}</main>
    </div>
  );
}
