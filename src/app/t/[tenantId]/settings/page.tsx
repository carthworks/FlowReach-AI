import { headers } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { crmWebhooks, documents as documentsTable, funnels as funnelsTable, funnelVersions } from "@/db/schema";
import { CATEGORY_LABEL, CATEGORY_ORDER, MAX_DOCS_PER_REPLY, publicUrl } from "@/services/documents";
import { CRM_EVENTS } from "@/services/crm-webhook";
import CrmWebhookForm from "./CrmWebhookForm";
import DeleteDocButton from "./DeleteDocButton";
import UploadForm from "./UploadForm";
import { deleteDocument, saveFunnelConfig, saveWhatsApp, uploadDocument } from "./actions";

const CATEGORY_STYLE: Record<string, string> = {
  price_list: "bg-orange-100 text-orange-800",
  product_catalogue: "bg-sky-100 text-sky-800",
  marketing_deck: "bg-purple-100 text-purple-800",
  brochure: "bg-emerald-100 text-emerald-800",
  other: "bg-slate-100 text-slate-700",
};

function size(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function Settings({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const { tenant } = await requireTenant(tenantId);
  const funnels = await db.query.funnels.findMany({
    where: eq(funnelsTable.tenantId, tenantId),
    with: { versions: { orderBy: desc(funnelVersions.version), limit: 1 } },
  });
  const docs = (await db.query.documents.findMany({ where: eq(documentsTable.tenantId, tenantId) })).sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.title.localeCompare(b.title),
  );
  const crm = await db.query.crmWebhooks.findFirst({ where: eq(crmWebhooks.tenantId, tenantId) });
  const inUse = new Set(funnels.flatMap((f) => (f.config.documentIds ?? "").split(",").filter(Boolean)));
  const wa = tenant.waAccount;
  const h = await headers();
  const webhookUrl = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/api/webhooks/whatsapp`;

  return (
    <div className="space-y-6">
      {/* Documents library */}
      <section id="documents" className="card scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-black text-navy">Documents</h2>
          <p className="text-xs text-slate-500">
            Upload the PDFs this client shares on WhatsApp: price lists, product catalogues, marketing decks, brochures.
            Then choose below which ones the workflow sends.
          </p>
        </div>
        <UploadForm action={uploadDocument.bind(null, tenantId)} />
        {docs.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">No documents yet. Upload your first PDF above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Title</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Size</th>
                  <th className="py-2 pr-4">Workflow</th>
                  <th className="py-2 pr-4">Uploaded</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-4">
                      <a href={publicUrl(d)} target="_blank" rel="noreferrer" className="font-semibold text-navy hover:text-brand">📄 {d.title}</a>
                      <p className="text-[11px] text-slate-400">{d.filename}</p>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${CATEGORY_STYLE[d.category]}`}>{CATEGORY_LABEL[d.category]}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">{size(d.sizeBytes)}</td>
                    <td className="py-2.5 pr-4 text-xs">
                      {inUse.has(d.id) ? <span className="font-semibold text-emerald-700">✓ Sent to customers</span> : <span className="text-slate-400">Not sent</span>}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">{d.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="py-2.5 text-right">
                      <DeleteDocButton action={deleteDocument.bind(null, tenantId, d.id)} title={d.title} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {funnels.map((f) => {
          const config = f.config;
          const chosen = new Set((config.documentIds ?? "").split(",").filter(Boolean));
          return (
            <form key={f.id} action={saveFunnelConfig.bind(null, tenantId, f.id)} className="card space-y-4">
              <div>
                <h2 className="text-lg font-black text-navy">Workflow: {f.name}</h2>
                <p className="text-xs text-slate-500">
                  Version {f.versions[0]?.version ?? 1} · welcome with buttons → your documents or a call booking → team alert, with a
                  follow-up after 1 hour.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="businessName">Business name used in messages</label>
                <input className="input" id="businessName" name="businessName" defaultValue={config.businessName} maxLength={80} />
              </div>
              <div>
                <label className="label" htmlFor="docBtn">First button label (max 20 characters)</label>
                <input className="input" id="docBtn" name="docBtn" defaultValue={config.docBtn || "Send Price List"} maxLength={20} placeholder="e.g. Get Catalogues" />
                <p className="mt-1 text-[11px] text-slate-500">Customers tap this to receive the documents ticked below.</p>
              </div>

              <fieldset>
                <legend className="label">Documents to send when the button is tapped</legend>
                {docs.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    No documents uploaded yet. <a href="#documents" className="font-semibold underline">Upload a PDF</a> first.
                    Until then, customers are told your team will share the details, and your team is alerted.
                  </p>
                ) : (
                  <div className="space-y-1.5 rounded-xl border border-slate-200 p-3">
                    {docs.map((d) => (
                      <label key={d.id} className="flex items-center gap-2.5 text-sm">
                        <input type="checkbox" name="documentIds" value={d.id} defaultChecked={chosen.has(d.id)} className="h-4 w-4 accent-[var(--color-navy)]" />
                        <span className="min-w-0 flex-1 truncate text-slate-800">{d.title}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${CATEGORY_STYLE[d.category]}`}>{CATEGORY_LABEL[d.category]}</span>
                      </label>
                    ))}
                    <p className="pt-1 text-[11px] text-slate-500">Sent in the order listed, up to {MAX_DOCS_PER_REPLY} per reply.</p>
                  </div>
                )}
              </fieldset>

              <details className="rounded-xl border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">Use an external link instead (optional)</summary>
                <div className="mt-3">
                  <label className="label" htmlFor="priceListUrl">PDF link (https), used only when no document is ticked</label>
                  <input className="input" id="priceListUrl" name="priceListUrl" type="url" defaultValue={config.priceListUrl} placeholder="https://…" />
                </div>
              </details>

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
            <br />Live mode also needs <code>APP_URL</code> set to your public https address, so WhatsApp can download your PDFs.
          </div>
          <button className="btn-primary">Save connection</button>
        </form>
      </div>

      <CrmWebhookForm
        tenantId={tenantId}
        events={CRM_EVENTS}
        initial={
          crm
            ? {
                url: crm.url,
                hasSecret: Boolean(crm.secretEnc),
                enabled: crm.enabled,
                events: crm.events,
                lastStatus: crm.lastStatus,
                lastError: crm.lastError,
                lastSentAt: crm.lastSentAt ? crm.lastSentAt.toISOString() : null,
              }
            : null
        }
      />
    </div>
  );
}
