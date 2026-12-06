import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, crmWebhooks, tenants, type Contact, type Lead } from "@/db/schema";
import { decryptSecret } from "@/lib/crypto";
import { env } from "@/lib/env";

export const CRM_EVENTS = [
  { id: "lead.created", label: "Lead created", desc: "New WhatsApp contact starts a workflow" },
  { id: "lead.updated", label: "Lead updated", desc: "Step, score, or captured fields change" },
  { id: "lead.handover", label: "Human handover / team alert", desc: "Lead books a call or asks for an agent" },
  { id: "lead.opted_out", label: "Opted out (STOP)", desc: "Contact opted out — mark DND in CRM" },
] as const;

export type CrmEventName = (typeof CRM_EVENTS)[number]["id"] | "lead.test";

export interface CrmWebhookPayload {
  event: CrmEventName;
  deliveryId: string;
  timestamp: string;
  tenant: { id: string; name: string; slug: string; industry: string | null };
  contact: { waId: string; name: string | null; consent: string };
  lead: {
    id: string;
    status: string;
    stepId: string;
    score: number;
    source: string | null;
    fields: Record<string, string>;
  };
  inboxUrl: string | null;
}

/** HMAC-SHA256 signature sent in X-FlowReach-Signature: sha256=<hex>. */
export function signWebhookPayload(rawBody: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

/** Strips internal _timer* keys from lead.fields before sending to external CRMs. */
export function cleanLeadFields(fields: Record<string, string> | null | undefined): Record<string, string> {
  if (!fields) return {};
  return Object.fromEntries(Object.entries(fields).filter(([k]) => !k.startsWith("_")));
}

export function buildCrmPayload(args: {
  event: CrmEventName;
  deliveryId?: string;
  tenant: { id: string; name: string; slug: string; industry: string | null };
  contact: Pick<Contact, "waId" | "name" | "consent">;
  lead: Pick<Lead, "id" | "status" | "stepId" | "score" | "source" | "fields">;
  conversationId?: string | null;
}): CrmWebhookPayload {
  const base = env.appUrl();
  return {
    event: args.event,
    deliveryId: args.deliveryId ?? randomUUID(),
    timestamp: new Date().toISOString(),
    tenant: args.tenant,
    contact: { waId: args.contact.waId, name: args.contact.name, consent: args.contact.consent },
    lead: {
      id: args.lead.id,
      status: args.lead.status,
      stepId: args.lead.stepId,
      score: args.lead.score,
      source: args.lead.source,
      fields: cleanLeadFields(args.lead.fields),
    },
    inboxUrl: args.conversationId ? `${base}/t/${args.tenant.id}/inbox?c=${args.conversationId}` : null,
  };
}

async function deliver(
  webhook: { id: string; tenantId: string; url: string; secretEnc: string | null },
  payload: CrmWebhookPayload,
): Promise<{ ok: boolean; status: number | null; error: string | null }> {
  const raw = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "FlowReach-AI-Webhook/1.0",
    "X-FlowReach-Event": payload.event,
    "X-FlowReach-Delivery": payload.deliveryId,
  };
  if (webhook.secretEnc) {
    try {
      headers["X-FlowReach-Signature"] = signWebhookPayload(raw, decryptSecret(webhook.secretEnc));
    } catch {
      // Ignore decrypt failure; still attempt delivery without signature
    }
  }

  let status: number | null = null;
  let error: string | null = null;
  let ok = false;

  try {
    const res = await fetch(webhook.url, {
      method: "POST",
      headers,
      body: raw,
      signal: AbortSignal.timeout(5000),
    });
    status = res.status;
    ok = res.ok;
    if (!ok) error = `HTTP ${res.status} ${res.statusText}`.trim();
  } catch (e) {
    error = e instanceof Error ? e.message : "Network error";
  }

  await db
    .update(crmWebhooks)
    .set({ lastStatus: status, lastError: error, lastSentAt: new Date() })
    .where(eq(crmWebhooks.id, webhook.id))
    .catch(() => undefined);

  await db
    .insert(auditLogs)
    .values({
      tenantId: webhook.tenantId,
      action: ok ? "crm.webhook.sent" : "crm.webhook.failed",
      target: payload.lead.id,
      detail: { event: payload.event, status, error, deliveryId: payload.deliveryId },
    })
    .catch(() => undefined);

  return { ok, status, error };
}

/**
 * Dispatches a CRM webhook if configured, enabled, and subscribed to this event.
 * Never throws so CRM outages or latency never block WhatsApp automation.
 */
export async function dispatchCrmEvent(
  tenantId: string,
  event: CrmEventName,
  data: {
    contact: Pick<Contact, "waId" | "name" | "consent">;
    lead: Pick<Lead, "id" | "status" | "stepId" | "score" | "source" | "fields">;
    conversationId?: string | null;
  },
): Promise<void> {
  try {
    const webhook = await db.query.crmWebhooks.findFirst({
      where: eq(crmWebhooks.tenantId, tenantId),
    });
    if (!webhook || !webhook.enabled) return;
    if (event !== "lead.test" && !webhook.events.includes(event)) return;

    const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
    if (!tenant) return;

    const payload = buildCrmPayload({
      event,
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, industry: tenant.industry },
      contact: data.contact,
      lead: data.lead,
      conversationId: data.conversationId,
    });
    await deliver(webhook, payload);
  } catch {
    // Graceful isolation: never fail inbound WhatsApp processing.
  }
}

/** Sends a signed test event to the saved CRM webhook URL and returns the live HTTP result. */
export async function sendTestCrmWebhook(tenantId: string) {
  const webhook = await db.query.crmWebhooks.findFirst({ where: eq(crmWebhooks.tenantId, tenantId) });
  if (!webhook) return { ok: false, status: null, error: "Save a CRM Webhook URL first." };
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
  if (!tenant) return { ok: false, status: null, error: "Tenant not found." };

  const payload = buildCrmPayload({
    event: "lead.test",
    tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, industry: tenant.industry },
    contact: { waId: "919800000001", name: "Test Lead (FlowReach)", consent: "implied" },
    lead: {
      id: `test-${randomUUID().slice(0, 8)}`,
      status: "handover",
      stepId: "call_booked",
      score: 50,
      source: "whatsapp",
      fields: { preferred_time: "Tomorrow 11 AM" },
    },
    conversationId: null,
  });
  return deliver(webhook, payload);
}
