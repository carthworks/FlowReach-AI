import dynamic from "next/dynamic";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { funnels as funnelsTable, funnelVersions } from "@/db/schema";
import { TEMPLATE_CATALOG } from "@/engine/templates/catalog";
import { loadDefinition } from "@/services/funnels";
import { installTemplateAction } from "./actions";

const WorkflowEditor = dynamic(() => import("./WorkflowEditor"), {
  loading: () => (
    <div className="space-y-4">
      <div className="card h-24 animate-pulse bg-slate-100" />
      <div className="card h-96 animate-pulse bg-slate-100" />
    </div>
  ),
});

export default async function WorkflowsPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ id?: string }>;
}) {
  const { tenantId } = await params;
  const { id: selectedFunnelId } = await searchParams;
  await requireTenant(tenantId);

  const clientFunnels = await db.query.funnels.findMany({
    where: eq(funnelsTable.tenantId, tenantId),
    orderBy: [desc(funnelsTable.isActive), funnelsTable.createdAt],
    with: { versions: { orderBy: desc(funnelVersions.version) } },
  });

  const selected =
    clientFunnels.find((f) => f.id === selectedFunnelId) ??
    clientFunnels.find((f) => f.isActive) ??
    clientFunnels[0];

  const liveVersion = selected
    ? selected.versions.find((v) => v.id === selected.liveVersionId) ?? selected.versions[0]
    : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
      {/* Left Sidebar: Installed Workflows + Industry Template Library */}
      <aside className="space-y-5">
        <div className="card space-y-3 p-4">
          <p className="text-xs font-black uppercase tracking-wider text-slate-400">
            Client Workflows ({clientFunnels.length})
          </p>
          <div className="space-y-2">
            {clientFunnels.map((f) => {
              const isCurrent = f.id === selected?.id;
              const live = f.versions.find((v) => v.id === f.liveVersionId) ?? f.versions[0];
              return (
                <Link
                  key={f.id}
                  href={`/t/${tenantId}/workflows?id=${f.id}`}
                  className={`block rounded-xl border p-3 transition ${
                    isCurrent
                      ? "border-navy bg-navy text-white"
                      : "border-slate-200 bg-white text-navy hover:border-brand"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold">{f.name}</span>
                    {f.isActive && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isCurrent ? "bg-wa text-navy" : "bg-green-100 text-green-800"
                        }`}
                      >
                        Active
                      </span>
                    )}
                  </div>
                  <p className={`mt-1 text-[11px] ${isCurrent ? "text-slate-300" : "text-slate-500"}`}>
                    v{live?.version ?? 1} · {f.key}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card space-y-3 p-4">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-slate-400">Industry Templates</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Install a ready-made funnel and customize every step.
            </p>
          </div>
          <div className="space-y-2.5">
            {TEMPLATE_CATALOG.map((t) => (
              <div key={t.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-brand">{t.industry}</p>
                <p className="mt-0.5 text-xs font-bold text-navy">{t.name}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">{t.tagline}</p>
                <form action={installTemplateAction.bind(null, tenantId, t.key)} className="mt-2.5">
                  <button className="btn-ghost w-full py-1.5 text-xs">Install &amp; Activate</button>
                </form>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Main Area: Visual Workflow Editor */}
      <div className="min-w-0">
        {selected && liveVersion ? (
          <WorkflowEditor
            key={`${selected.id}-${liveVersion.id}`}
            tenantId={tenantId}
            funnelId={selected.id}
            isActive={selected.isActive}
            liveVersionId={selected.liveVersionId}
            initialDefinition={loadDefinition(liveVersion.definition)}
            versions={selected.versions.map((v) => ({
              id: v.id,
              version: v.version,
              createdAt: v.createdAt.toISOString(),
            }))}
          />
        ) : (
          <div className="card text-sm text-slate-600">
            No workflows installed yet. Pick an industry template from the left to get started.
          </div>
        )}
      </div>
    </div>
  );
}
