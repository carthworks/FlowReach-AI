import { headers } from "next/headers";
import { requireTenant } from "@/lib/auth";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { funnels as funnelsTable, funnelVersions } from "@/db/schema";
import { saveFunnelConfig, saveWhatsApp } from "./actions";

export default async function Settings({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const { tenant } = await requireTenant(tenantId);
  const funnels = await db.query.funnels.findMany({
    where: eq(funnelsTable.tenantId, tenantId),
    with: { versions: { orderBy: desc(funnelVersions.version), limit: 1 } },
  });
  const wa = tenant.waAccount;
  const h = await headers();
  const webhookUrl = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/api/webhooks/whatsapp`;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {funnels.map((f) => {
        const config = f.config;
        return (
          <form key={f.id} action={saveFunnelConfig.bind(null, tenantId, f.id)} className="card space-y-4">
            <div>
              <h2 className="text-lg font-black text-navy">Workflow: {f.name}</h2>
              <p className="text-xs text-slate-500">Version {f.versions[0]?.version ?? 1} · reply → price list or call booking → team alert, with a follow-up after 1 hour.</p>
            </div>
            <div>
              <label className="label" htmlFor="businessName">Business name used in messages</label>
              <input className="input" id="businessName" name="businessName" defaultValue={config.businessName} />
            </div>
            <div>
              <label className="label" htmlFor="priceListUrl">Price list PDF link (https)</label>
              <input className="input" id="priceListUrl" name="priceListUrl" type="url" defaultValue={config.priceListUrl} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={f.isActive} /> Workflow is on
            </label>
            <button className="btn-primary">Save workflow</button>
          </form>
        );
      })}

      <form action={saveWhatsApp.bind(null, tenantId)} className="card space-y-4">
        <div>
          <h2 className="text-lg font-black text-navy">WhatsApp connection</h2>
          <p className="text-xs text-slate-500">Mock mode sends nothing. Live mode uses the official Meta WhatsApp Cloud API.</p>
        </div>
        <div>
          <label className="label" htmlFor="mode">Mode</label>
          <select className="input" id="mode" name="mode" defaultValue={wa?.mode ?? "mock"}>
            <option value="mock">Mock (testing)</option>
            <option value="live">Live (Meta Cloud API)</option>
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="phoneNumberId">Phone number ID</label>
            <input className="input" id="phoneNumberId" name="phoneNumberId" defaultValue={wa?.mode === "live" ? wa.phoneNumberId : ""} placeholder="From Meta app → WhatsApp → API setup" />
          </div>
          <div>
            <label className="label" htmlFor="wabaId">WhatsApp Business Account ID</label>
            <input className="input" id="wabaId" name="wabaId" defaultValue={wa?.wabaId ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="displayPhone">Display number</label>
            <input className="input" id="displayPhone" name="displayPhone" defaultValue={wa?.displayPhone ?? ""} placeholder="+91 98xxx xxxxx" />
          </div>
          <div>
            <label className="label" htmlFor="accessToken">Access token</label>
            <input className="input" id="accessToken" name="accessToken" type="password" autoComplete="off" placeholder={wa?.accessTokenEnc ? "Saved (encrypted) — leave blank to keep" : "Permanent system-user token"} />
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          Webhook URL for Meta: <code className="break-all font-semibold text-navy">{webhookUrl}</code>
          <br />Verify token: the value of <code>WA_VERIFY_TOKEN</code> in your .env. Subscribe to the <b>messages</b> field.
        </div>
        <button className="btn-primary">Save connection</button>
      </form>
    </div>
  );
}
