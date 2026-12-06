import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import { requireTenant } from "@/lib/auth";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads as leadsTable } from "@/db/schema";

const STATUS_STYLE: Record<string, string> = {
  active: "bg-sky-100 text-sky-800",
  handover: "bg-orange-100 text-orange-800",
  done: "bg-green-100 text-green-800",
  opted_out: "bg-slate-200 text-slate-600",
};

export default async function Leads({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  await requireTenant(tenantId);
  const leads = await db.query.leads.findMany({
    where: eq(leadsTable.tenantId, tenantId),
    orderBy: desc(leadsTable.updatedAt),
    limit: 200,
    with: { contact: { with: { conversation: true } } },
  });
  const counts = await db
    .select({ status: leadsTable.status, total: count() })
    .from(leadsTable)
    .where(eq(leadsTable.tenantId, tenantId))
    .groupBy(leadsTable.status);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {(["active", "handover", "done", "opted_out"] as const).map((s) => (
          <div key={s} className="card">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{s.replace("_", " ")}</p>
            <p className="text-2xl font-black text-navy">{counts.find((c) => c.status === s)?.total ?? 0}</p>
          </div>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Step</th>
              <th className="px-4 py-3 text-right">Score</th>
              <th className="px-4 py-3">Details</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Updated</th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-4">
                  <EmptyState
                    icon="🎯"
                    title="No leads captured yet"
                    description="Start a test conversation in the Simulator to watch FlowReach qualify, score, and record your first lead."
                    actionLabel="Try the Simulator"
                    actionHref={`/t/${tenantId}/simulator`}
                  />
                </td>
              </tr>
            )}
            {leads.map((l) => (
              <tr key={l.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-3">
                  <Link className="font-semibold text-navy hover:text-brand" href={`/t/${tenantId}/inbox?c=${l.contact.conversation?.id ?? ""}`}>
                    {l.contact.name || `+${l.contact.waId}`}
                  </Link>
                </td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[l.status]}`}>{l.status.replace("_", " ")}</span></td>
                <td className="px-4 py-3 font-mono text-xs">{l.stepId}</td>
                <td className="px-4 py-3 text-right font-bold">{l.score}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {Object.entries(l.fields ?? {})
                    .filter(([k]) => !k.startsWith("_"))
                    .map(([k, v]) => `${k.replace("_", " ")}: ${v}`)
                    .join(" · ") || "—"}
                </td>
                <td className="px-4 py-3 text-xs">{l.source ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{l.updatedAt.toLocaleString("en-IN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
