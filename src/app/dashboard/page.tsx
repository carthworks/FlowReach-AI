import Link from "next/link";
import { count, eq, inArray, sql } from "drizzle-orm";
import Brand from "@/components/Brand";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { contacts, leads, memberships, tenants } from "@/db/schema";
import { logout } from "../login/actions";
import { createClient } from "./actions";

const INDUSTRIES = ["E-commerce & D2C", "Clinics & Diagnostics", "Real Estate", "Education & Coaching", "Services & Local Business", "B2B & Manufacturing"];

export default async function Dashboard() {
  const user = await requireUser();
  const list = await db.query.tenants.findMany({
    where: user.isAgencyAdmin
      ? undefined
      : inArray(tenants.id, db.select({ id: memberships.tenantId }).from(memberships).where(eq(memberships.userId, user.id))),
    orderBy: (t, { desc }) => desc(t.createdAt),
    with: { waAccount: true },
  });
  const ids = list.map((t) => t.id);
  const leadStats = ids.length
    ? await db
        .select({
          tenantId: leads.tenantId,
          total: count(),
          handover: sql<number>`count(*) filter (where ${leads.status} = 'handover')`.mapWith(Number),
        })
        .from(leads)
        .where(inArray(leads.tenantId, ids))
        .groupBy(leads.tenantId)
    : [];
  const contactStats = ids.length
    ? await db.select({ tenantId: contacts.tenantId, total: count() }).from(contacts).where(inArray(contacts.tenantId, ids)).groupBy(contacts.tenantId)
    : [];
  const leadsBy = new Map(leadStats.map((s) => [s.tenantId, s]));
  const contactsBy = new Map(contactStats.map((s) => [s.tenantId, s.total]));

  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="mb-8 flex items-center justify-between">
        <Brand />
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span>{user.name}{user.isAgencyAdmin && " · Agency admin"}</span>
          <Link href="/help" className="btn-ghost">Help</Link>
          <form action={logout}>
            <button className="btn-ghost">Sign out</button>
          </form>
        </div>
      </header>

      <h1 className="mb-4 text-2xl font-black text-navy">Clients</h1>
      {list.length === 0 ? (
        <div className="card text-sm text-slate-600">No clients yet. Add your first client below to get a Lead Reply workflow running in mock mode.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((t) => {
            const s = leadsBy.get(t.id);
            return (
              <Link key={t.id} href={`/t/${t.id}/inbox`} className="card block transition hover:border-brand">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-navy">{t.name}</p>
                    <p className="text-xs text-slate-500">{t.industry ?? "No industry set"}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${t.waAccount?.mode === "live" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                    {t.waAccount?.mode === "live" ? "Live" : "Mock mode"}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-600">
                  {s?.total ?? 0} leads · {contactsBy.get(t.id) ?? 0} contacts
                  {s?.handover ? <span className="ml-2 font-semibold text-accent">{s.handover} need a reply</span> : null}
                </p>
              </Link>
            );
          })}
        </div>
      )}

      {user.isAgencyAdmin && (
        <form action={createClient} className="card mt-8 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="label" htmlFor="name">New client name</label>
            <input className="input" id="name" name="name" required minLength={2} placeholder="e.g. City Care Clinic" />
          </div>
          <div>
            <label className="label" htmlFor="industry">Industry</label>
            <select className="input" id="industry" name="industry" defaultValue="">
              <option value="">Choose…</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </select>
          </div>
          <button className="btn-accent">Add client</button>
        </form>
      )}
    </div>
  );
}
