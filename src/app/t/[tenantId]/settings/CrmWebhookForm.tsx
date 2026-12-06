"use client";

import { useActionState, useEffect } from "react";
import { showToast } from "@/components/Toast";
import { saveCrmWebhook, testCrmWebhookAction, type CrmActionState } from "./actions";

interface EventDef {
  id: string;
  label: string;
  desc: string;
}

interface Props {
  tenantId: string;
  events: readonly EventDef[];
  initial: {
    url: string;
    hasSecret: boolean;
    enabled: boolean;
    events: string[];
    lastStatus: number | null;
    lastError: string | null;
    lastSentAt: string | null;
  } | null;
}

const INITIAL_STATE: CrmActionState = { ok: false, message: null, error: null };

export default function CrmWebhookForm({ tenantId, events, initial }: Props) {
  const [saveState, saveAction, saving] = useActionState(saveCrmWebhook.bind(null, tenantId), INITIAL_STATE);
  const [testState, testAction, testing] = useActionState(testCrmWebhookAction.bind(null, tenantId), INITIAL_STATE);

  useEffect(() => {
    if (saveState.ok && saveState.message) showToast(saveState.message, "success");
    else if (saveState.error) showToast(saveState.error, "error");
  }, [saveState]);

  useEffect(() => {
    if (testState.ok && testState.message) showToast(testState.message, "success");
    else if (testState.error) showToast(testState.error, "error");
  }, [testState]);

  const selected = new Set(initial?.events ?? events.map((e) => e.id));

  return (
    <section id="crm" className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-navy">CRM &amp; External Webhook Integration</h2>
          <p className="text-xs text-slate-500">
            Forward WhatsApp leads, scores, and handovers to <strong>MIN MURASU CRM</strong> (<code>minmurasu-crm.vercel.app</code>), n8n, HubSpot, or Zoho in real time.
          </p>
        </div>
        {initial && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              initial.enabled ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"
            }`}
          >
            {initial.enabled ? "Connected" : "Paused"}
          </span>
        )}
      </div>

      <form action={saveAction} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[1.5fr_1fr]">
          <div>
            <label className="label" htmlFor="crm-url">CRM Webhook URL (https)</label>
            <input
              className="input"
              id="crm-url"
              name="url"
              type="url"
              defaultValue={initial?.url ?? ""}
              placeholder="https://minmurasu-crm.vercel.app/api/integrations/flowreach/webhook"
            />
            <p className="mt-1 text-[11px] text-slate-500">Leave blank and save to disconnect.</p>
          </div>
          <div>
            <label className="label" htmlFor="crm-secret">Signing secret (HMAC-SHA256)</label>
            <input
              className="input"
              id="crm-secret"
              name="secret"
              type="password"
              autoComplete="off"
              placeholder={initial?.hasSecret ? "Saved (encrypted) — leave blank to keep" : "Shared secret verified via X-FlowReach-Signature"}
            />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="label">Events to forward</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {events.map((ev) => (
              <label
                key={ev.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs hover:border-brand/50"
              >
                <input
                  type="checkbox"
                  name="events"
                  value={ev.id}
                  defaultChecked={selected.has(ev.id)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-bold text-navy">{ev.label}</span>
                  <span className="text-[11px] text-slate-500">{ev.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" name="enabled" defaultChecked={initial?.enabled ?? true} />
            Enable webhook delivery
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save CRM webhook"}
            </button>
          </div>
        </div>
      </form>

      <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
        <summary className="cursor-pointer font-bold text-navy">
          Receiver guide: headers &amp; sample JSON payload
        </summary>
        <div className="mt-3 space-y-2">
          <p>
            Every <code>POST</code> sends headers <code>X-FlowReach-Event</code>, <code>X-FlowReach-Delivery</code>, and{" "}
            <code>X-FlowReach-Signature: sha256=&lt;HMAC-SHA256(rawBody, secret)&gt;</code>. Upsert leads in your CRM by{" "}
            <code>contact.waId</code> (or <code>lead.id</code>) to stay idempotent.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{`{
  "event": "lead.handover",
  "deliveryId": "uuid",
  "timestamp": "2026-12-06T14:20:00.000Z",
  "tenant": { "id": "${tenantId}", "name": "Client Name", "slug": "client-slug", "industry": "..." },
  "contact": { "waId": "919800000001", "name": "Priya", "consent": "implied" },
  "lead": {
    "id": "lead_id",
    "status": "handover",
    "stepId": "call_booked",
    "score": 50,
    "source": "whatsapp",
    "fields": { "preferred_time": "Tomorrow 11 AM" }
  },
  "inboxUrl": "https://your-app.vercel.app/t/${tenantId}/inbox?c=conv_id"
}`}</pre>
        </div>
      </details>

      {initial && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-xs">
          <div className="text-slate-600">
            <span className="font-semibold text-navy">Last delivery: </span>
            {initial.lastSentAt ? (
              <>
                {initial.lastError ? (
                  <span className="font-semibold text-red-700">{initial.lastError}</span>
                ) : (
                  <span className="font-semibold text-emerald-700">HTTP {initial.lastStatus} OK</span>
                )}
                <span className="ml-1.5 text-slate-400">
                  ({new Date(initial.lastSentAt).toLocaleString("en-IN")})
                </span>
              </>
            ) : (
              <span className="text-slate-400">No events sent yet</span>
            )}
          </div>

          <form action={testAction}>
            <button type="submit" className="btn-ghost py-1.5 text-xs" disabled={testing}>
              {testing ? "Sending test…" : "Send test event"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
