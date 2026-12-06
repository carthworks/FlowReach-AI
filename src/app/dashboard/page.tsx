import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import AppHeader from "@/components/AppHeader";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberships, tenants } from "@/db/schema";
import { getInsights, type Insights } from "@/services/insights";
import { TEMPLATE_CATALOG } from "@/engine/templates/catalog";
import AddClientModal from "./AddClientModal";

export const dynamic = "force-dynamic";

const PROBLEM_LABEL: Record<string, string> = {
  WINDOW_RESPECTED: "24-hour window closed",
  NO_SEND_WITHOUT_CONSENT: "No consent for this message",
  OPT_OUT_IS_FINAL: "Contact opted out",
};

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  const h = Math.floor(seconds / 3600);
  return `${h} h ${Math.round((seconds % 3600) / 60)} min`;
}

function ago(date: Date | null): string {
  if (!date) return "No activity yet";
  const s = (Date.now() - date.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function Dashboard() {
  const user = await requireUser();
  const list = await db.query.tenants.findMany({
    where: user.isAgencyAdmin
      ? undefined
      : inArray(tenants.id, db.select({ id: memberships.tenantId }).from(memberships).where(eq(memberships.userId, user.id))),
    orderBy: (t, { desc }) => desc(t.createdAt),
    with: { waAccount: true, crmWebhook: true },
  });
  const ins = await getInsights(list.map((t) => t.id));
  const liveCount = list.filter((t) => t.waAccount?.mode === "live").length;
  const crmCount = list.filter((t) => t.crmWebhook?.enabled).length;

  return (
    <>
    <AppHeader user={user} />
    <div className="mx-auto max-w-7xl p-4 sm:p-6">

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-navy">{greeting()}, {user.name.split(" ")[0]}</h1>
          <p className="text-sm text-slate-500">
            {list.length} client{list.length === 1 ? "" : "s"} · {liveCount} live · {crmCount} CRM synced · figures for the last 7 days unless noted
          </p>
        </div>
        <WorkerBadge worker={ins.worker} />
      </div>

      <KpiRow ins={ins} />

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <LeadsChart ins={ins} />
        <Attention ins={ins} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Delivery ins={ins} />
        <Pipeline ins={ins} />
      </div>

      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-navy">Clients</h2>
        {user.isAgencyAdmin && (
          <AddClientModal
            templates={TEMPLATE_CATALOG.map((t) => ({
              key: t.key,
              name: t.name,
              industry: t.industry,
              tagline: t.tagline,
              defaultDocBtn: t.defaultConfig.docBtn ?? "Send Price List",
            }))}
          />
        )}
      </div>
      {list.length === 0 ? (
        <div className="card text-sm text-slate-600">No clients yet. Click <strong>+ Add Client</strong> above to onboard your first client workspace.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => {
            const s = ins.perTenant.get(t.id);
            return (
              <Link key={t.id} href={`/t/${t.id}/inbox`} className="card-interactive block">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-navy">{t.name}</p>
                    <p className="truncate text-xs text-slate-500">{t.industry ?? "No industry set"}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {t.crmWebhook?.enabled && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800" title={`CRM webhook: ${t.crmWebhook.url}`}>
                        CRM
                      </span>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${t.waAccount?.mode === "live" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                      {t.waAccount?.mode === "live" ? "Live" : "Mock"}
                    </span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <Mini label="Leads 7d" value={s?.leads7 ?? 0} />
                  <Mini label="Need reply" value={s?.needsReply ?? 0} alert={(s?.needsReply ?? 0) > 0} />
                  <div>
                    <p className="text-xs font-bold text-navy">{ago(s?.lastActivity ?? null)}</p>
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Last message</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
    </>
  );
}

function Mini({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div>
      <p className={`text-lg font-black ${alert ? "text-accent" : "text-navy"}`}>{value}</p>
      <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  );
}

function WorkerBadge({ worker }: { worker: Insights["worker"] }) {
  if (worker.running === null) {
    return <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">Queue unreachable — is Redis running?</span>;
  }
  if (!worker.running) {
    return (
      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
        Worker stopped{worker.waiting ? ` · ${worker.waiting} message${worker.waiting === 1 ? "" : "s"} waiting` : ""} — run npm run worker
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
      <span className="h-2 w-2 rounded-full bg-wa" /> Automation running{worker.waiting > 5 ? ` · ${worker.waiting} in queue` : ""}
    </span>
  );
}

function KpiRow({ ins }: { ins: Insights }) {
  const delta = ins.leads7 - ins.leadsPrev7;
  const callRate = ins.leads7 ? Math.round((ins.calls7 / ins.leads7) * 100) : 0;
  const tiles: { label: string; value: string; sub: string; tone?: "good" | "bad" | "alert"; href?: string }[] = [
    {
      label: "New leads",
      value: String(ins.leads7),
      sub: ins.leadsPrev7 === 0 && ins.leads7 === 0 ? "No leads yet" : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)} vs previous 7 days`,
      tone: delta > 0 ? "good" : delta < 0 ? "bad" : undefined,
    },
    {
      label: "Need a reply",
      value: String(ins.needsReply),
      sub: ins.needsReply ? "Waiting for your team" : "All caught up",
      tone: ins.needsReply ? "alert" : "good",
      href: ins.attention[0] ? `/t/${ins.attention[0].tenantId}/inbox${ins.attention[0].conversationId ? `?c=${ins.attention[0].conversationId}` : ""}` : undefined,
    },
    {
      label: "Calls requested",
      value: String(ins.calls7),
      sub: ins.leads7 ? `${callRate}% of new leads` : "From the Lead Reply flow",
    },
    {
      label: "First auto-reply",
      value: ins.medianReplySeconds == null ? "—" : duration(ins.medianReplySeconds),
      sub: ins.repliedConversations ? `Median over ${ins.repliedConversations} new chat${ins.repliedConversations === 1 ? "" : "s"}` : "No new chats yet",
    },
    {
      label: "Opt-outs",
      value: String(ins.optOuts7),
      sub: ins.optOuts7 ? "Customers who sent STOP" : "Nobody unsubscribed",
      tone: ins.optOuts7 > 0 ? "bad" : undefined,
    },
  ];
  const toneClass = { good: "text-emerald-700", bad: "text-red-700", alert: "text-accent" };
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t, i) => {
        const span = i === tiles.length - 1 ? "col-span-2 md:col-span-1" : "";
        const body = (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.label}</p>
            <p className={`mt-1 text-3xl font-black ${t.tone === "alert" ? "text-accent" : "text-navy"}`}>{t.value}</p>
            <p className={`mt-0.5 text-xs ${t.tone ? toneClass[t.tone] : "text-slate-500"}`}>{t.sub}</p>
          </>
        );
        return t.href ? (
          <Link key={t.label} href={t.href} className={`card block transition hover:border-accent ${span}`}>{body}</Link>
        ) : (
          <div key={t.label} className={`card ${span}`}>{body}</div>
        );
      })}
    </div>
  );
}

function LeadsChart({ ins }: { ins: Insights }) {
  const max = Math.max(1, ...ins.leadsByDay.map((d) => d.n));
  const total = ins.leadsByDay.reduce((a, d) => a + d.n, 0);
  const fmt = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <section className="card">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-sm font-black text-navy">New leads per day</h2>
        <span className="text-xs text-slate-500">Last 14 days · {total} total</span>
      </div>
      {total === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No leads in the last 14 days. Try the Simulator in any client to see this fill in.</p>
      ) : (
        <div className="flex h-44 items-end gap-1.5" role="img" aria-label={`New leads per day, last 14 days, ${total} in total`}>
          {ins.leadsByDay.map((d, i) => {
            const isToday = i === ins.leadsByDay.length - 1;
            return (
              <div key={d.day} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${fmt(d.day)}: ${d.n} lead${d.n === 1 ? "" : "s"}`}>
                <span className="text-[10px] font-bold text-slate-500">{d.n || ""}</span>
                <div
                  className={`w-full rounded-t-md ${isToday ? "bg-accent" : "bg-brand/70 group-hover:bg-brand"}`}
                  style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n ? 4 : 1 }}
                />
                <span className={`h-3 whitespace-nowrap text-[9px] leading-3 ${isToday ? "font-bold text-accent" : "text-slate-400"}`}>
                  {(i % 3 === 1 && i < ins.leadsByDay.length - 2) || isToday ? fmt(d.day) : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Attention({ ins }: { ins: Insights }) {
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-sm font-black text-navy">Needs attention</h2>
        {ins.attention.length === 0 ? (
          <p className="mt-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">No chats are waiting for a person.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {ins.attention.map((a) => (
              <li key={a.leadId}>
                <Link href={`/t/${a.tenantId}/inbox${a.conversationId ? `?c=${a.conversationId}` : ""}`} className="flex items-center justify-between gap-2 py-2 hover:text-brand">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-navy">{a.contact}</span>
                    <span className="block truncate text-[11px] text-slate-500">{a.tenantName}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-800">waiting {ago(a.since).replace(" ago", "")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Messages not sent · last 24 h</h3>
        {ins.problems24.length === 0 ? (
          <p className="mt-1.5 text-xs text-slate-500">None. Every reply passed the send rules.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {ins.problems24.map((p) => (
              <li key={p.reason} className="flex justify-between text-xs">
                <span className="text-slate-700">{PROBLEM_LABEL[p.reason] ?? p.reason}</span>
                <span className="font-bold text-red-700">{p.n}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Delivery({ ins }: { ins: Insights }) {
  const d = ins.delivery7;
  const parts = [
    { key: "read", label: "Read", n: d.read, cls: "bg-emerald-600" },
    { key: "delivered", label: "Delivered", n: d.delivered, cls: "bg-emerald-400" },
    { key: "sent", label: "Sent", n: d.sent, cls: "bg-brand" },
    { key: "queued", label: "Queued", n: d.queued, cls: "bg-slate-300" },
    { key: "blocked", label: "Blocked", n: d.blocked, cls: "bg-accent" },
    { key: "failed", label: "Failed", n: d.failed, cls: "bg-red-500" },
  ];
  const total = parts.reduce((a, p) => a + p.n, 0);
  const ok = d.read + d.delivered + d.sent;
  return (
    <section className="card">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-black text-navy">Outgoing messages</h2>
        <span className="text-xs text-slate-500">{total} in 7 days{total ? ` · ${Math.round((ok / total) * 100)}% sent` : ""}</span>
      </div>
      {total === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No messages sent yet.</p>
      ) : (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Outgoing messages by status">
            {parts.filter((p) => p.n).map((p) => (
              <div key={p.key} className={p.cls} style={{ width: `${(p.n / total) * 100}%` }} title={`${p.label}: ${p.n}`} />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-y-2 text-xs">
            {parts.map((p) => (
              <span key={p.key} className="inline-flex items-center gap-1.5 text-slate-600">
                <span className={`h-2.5 w-2.5 rounded-sm ${p.cls}`} /> {p.label} <b className="text-navy">{p.n}</b>
              </span>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Delivered and Read appear only for live clients; mock messages stay at Sent.</p>
        </>
      )}
    </section>
  );
}

function Pipeline({ ins }: { ins: Insights }) {
  const s = ins.statusNow;
  const rows = [
    { label: "In the workflow", n: s.active, cls: "bg-brand" },
    { label: "With your team", n: s.handover, cls: "bg-accent" },
    { label: "Completed", n: s.done, cls: "bg-emerald-500" },
    { label: "Opted out", n: s.opted_out, cls: "bg-slate-400" },
  ];
  const max = Math.max(1, ...rows.map((r) => r.n));
  const total = rows.reduce((a, r) => a + r.n, 0);
  return (
    <section className="card">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-black text-navy">All leads by status</h2>
        <span className="text-xs text-slate-500">{total} total · right now</span>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[120px_1fr_36px] items-center gap-3 text-xs">
            <span className="text-slate-600">{r.label}</span>
            <div className="h-2.5 rounded-full bg-slate-100">
              <div className={`h-2.5 rounded-full ${r.cls}`} style={{ width: `${(r.n / max) * 100}%` }} />
            </div>
            <span className="text-right font-bold text-navy">{r.n}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
