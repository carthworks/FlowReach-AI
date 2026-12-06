import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auditLogs,
  consentEvents,
  contacts,
  conversations,
  funnels,
  leadEvents,
  leads,
  messages,
  type Contact,
  type Lead,
} from "@/db/schema";
import { QUEUE, queue, timerJobId, type InboundJob, type OutboundJob, type TimerJob } from "@/lib/queue";
import { env } from "@/lib/env";
import { sendQueuedMessage } from "./outbound";
import { dispatchCrmEvent } from "./crm-webhook";
import { detectConsentKeyword, isWindowOpen } from "@/engine/guards";
import { initialState, runFunnel } from "@/engine/interpreter";
import type { EngineAction, EngineEvent, FunnelDefinition, LeadState } from "@/engine/types";
import type { OutboundPayload } from "@/whatsapp/sender";
import { parseWebhook, type StatusUpdate } from "@/whatsapp/webhook";
import { asConfig, ensureLatestTemplate, loadDefinition } from "./funnels";
import { documentsForConfig } from "./documents";

const STATUS_RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };

/** Webhook entry point: cheap and fast. Messages are queued, statuses applied directly. */
export async function handleWebhookBody(body: unknown): Promise<{ queued: number; statuses: number }> {
  let queued = 0;
  let statuses = 0;
  for (const batch of parseWebhook(body)) {
    for (const message of batch.messages) {
      const job: InboundJob = { phoneNumberId: batch.phoneNumberId, message };
      if (env.useInlineQueue()) {
        await processInbound(job);
      } else {
        // jobId dedupes Meta's retries at the queue level too.
        await queue(QUEUE.inbound).add("inbound", job, { jobId: `in-${message.waMessageId.replace(/[^\w.-]/g, "_")}` });
      }
      queued++;
    }
    for (const s of batch.statuses) {
      await applyStatus(s);
      statuses++;
    }
  }
  return { queued, statuses };
}

async function applyStatus(s: StatusUpdate) {
  const msg = await db.query.messages.findFirst({ where: eq(messages.waMessageId, s.waMessageId) });
  if (!msg || msg.direction !== "out") return;
  // Never downgrade (e.g. a late "delivered" after "read").
  if (s.status !== "failed" && (STATUS_RANK[s.status] ?? 0) <= (STATUS_RANK[msg.status] ?? 0)) return;
  await db.update(messages).set({ status: s.status, error: s.error ?? null }).where(eq(messages.id, msg.id));
}

/** Worker: one inbound WhatsApp message. Safe to run twice (WEBHOOK_IDEMPOTENT). */
export async function processInbound({ phoneNumberId, message }: InboundJob): Promise<void> {
  const account = await db.query.waAccounts.findFirst({ where: (w, { eq }) => eq(w.phoneNumberId, phoneNumberId) });
  if (!account) return; // number not connected to any client
  const tenantId = account.tenantId;
  const receivedAt = new Date(message.timestamp * 1000 || Date.now());

  const [contact] = await db
    .insert(contacts)
    .values({ tenantId, waId: message.from, name: message.profileName || null })
    .onConflictDoUpdate({
      target: [contacts.tenantId, contacts.waId],
      set: message.profileName ? { name: message.profileName } : { waId: message.from },
    })
    .returning();
  const [conversation] = await db
    .insert(conversations)
    .values({ tenantId, contactId: contact.id })
    .onConflictDoUpdate({ target: conversations.contactId, set: { contactId: contact.id } })
    .returning();

  const inserted = await db
    .insert(messages)
    .values({
      tenantId,
      conversationId: conversation.id,
      direction: "in",
      kind: message.type,
      text: message.text ?? null,
      payload: { buttonId: message.buttonId ?? null, referral: message.referral ?? null },
      waMessageId: message.waMessageId,
      status: "received",
      sentBy: "contact",
    })
    .onConflictDoNothing({ target: messages.waMessageId })
    .returning({ id: messages.id });
  if (inserted.length === 0) return; // already processed

  await db.update(conversations).set({ lastMessageAt: receivedAt }).where(eq(conversations.id, conversation.id));
  let current = (await db.update(contacts).set({ lastInboundAt: receivedAt }).where(eq(contacts.id, contact.id)).returning())[0];

  if (current.consent === "unknown") current = await setConsent(current, "implied", "contact_started_chat");

  const keyword = message.buttonId ? null : detectConsentKeyword(message.text);
  if (keyword === "stop") {
    current = await setConsent(current, "opted_out", "stop_keyword");
    const open = await db.query.leads.findMany({ where: and(eq(leads.contactId, contact.id), ne(leads.status, "opted_out")) });
    for (const lead of open) {
      await cancelTimers(lead);
      await db.update(leads).set({ status: "opted_out", awaiting: false }).where(eq(leads.id, lead.id));
      await logEvent(lead, "opted_out", {}, "contact");
      await dispatchCrmEvent(tenantId, "lead.opted_out", {
        contact: current,
        lead: { ...lead, status: "opted_out" },
        conversationId: conversation.id,
      });
    }
    await enqueueOut(
      tenantId,
      conversation.id,
      { kind: "text", text: "You've been unsubscribed and won't get more messages from us. Reply START to subscribe again." },
      "system",
      { optoutConfirmation: true },
    );
    return;
  }
  if (keyword === "start") {
    await setConsent(current, "opted_in", "start_keyword");
    await enqueueOut(tenantId, conversation.id, { kind: "text", text: "You're subscribed again. How can we help?" }, "system");
    return;
  }
  if (current.consent === "opted_out") return; // OPT_OUT_IS_FINAL: no automation
  if (conversation.humanTakeover) return; // a team member is handling this chat

  const event: EngineEvent = { type: "inbound", text: message.text, buttonId: message.buttonId };
  const existing = await db.query.leads.findFirst({
    where: and(eq(leads.contactId, contact.id), inArray(leads.status, ["active", "handover", "done"])),
    orderBy: desc(leads.updatedAt),
    with: { funnelVersion: { with: { funnel: true } } },
  });
  if (existing) {
    const def = loadDefinition(existing.funnelVersion.definition);
    await advance(existing, def, asConfig(existing.funnelVersion.funnel.config), current, event);
    return;
  }

  const funnel = await db.query.funnels.findFirst({
    where: and(eq(funnels.tenantId, tenantId), eq(funnels.isActive, true)),
    orderBy: funnels.createdAt,
  });
  if (!funnel) return;
  const version = await ensureLatestTemplate(funnel);
  if (!version) return;
  const def = loadDefinition(version.definition);
  const [lead] = await db
    .insert(leads)
    .values({
      tenantId,
      contactId: contact.id,
      funnelVersionId: version.id,
      stepId: def.start,
      source: message.referral?.sourceType ?? "whatsapp",
    })
    .returning();
  await logEvent(lead, "lead_created", { funnel: def.key, version: version.version }, "system");
  await dispatchCrmEvent(tenantId, "lead.created", {
    contact: current,
    lead,
    conversationId: conversation.id,
  });
  await advance(lead, def, asConfig(funnel.config), current, { type: "start" });
}

/** Worker: a follow-up timer fired. */
export async function processTimer({ leadId, stepId }: TimerJob): Promise<void> {
  const lead = await db.query.leads.findFirst({
    where: eq(leads.id, leadId),
    with: { contact: true, funnelVersion: { with: { funnel: true } } },
  });
  if (!lead) return;
  const conversation = await db.query.conversations.findFirst({ where: eq(conversations.contactId, lead.contactId) });
  if (conversation?.humanTakeover) return;
  const def = loadDefinition(lead.funnelVersion.definition);
  await advance(lead, def, asConfig(lead.funnelVersion.funnel.config), lead.contact, { type: "timer", stepId });
}

async function advance(lead: Lead, def: FunnelDefinition, config: Record<string, string>, contact: Contact, event: EngineEvent) {
  const state: LeadState = {
    stepId: lead.stepId,
    status: lead.status,
    awaiting: lead.awaiting,
    fields: lead.fields ?? {},
    score: lead.score,
  };
  const documents = await documentsForConfig(lead.tenantId, config);
  const result = runFunnel(def, event.type === "start" ? initialState(def) : state, event, { name: contact.name, config, documents });
  const [saved] = await db
    .update(leads)
    .set({
      stepId: result.state.stepId,
      status: result.state.status,
      awaiting: result.state.awaiting,
      fields: result.state.fields,
      score: result.state.score,
    })
    .where(eq(leads.id, lead.id))
    .returning();
  await executeActions(saved, def, contact, result.actions);
  if (
    event.type === "inbound" &&
    (saved.stepId !== lead.stepId || saved.score !== lead.score || saved.status !== lead.status)
  ) {
    const conv = await db.query.conversations.findFirst({ where: eq(conversations.contactId, contact.id) });
    await dispatchCrmEvent(saved.tenantId, "lead.updated", {
      contact,
      lead: saved,
      conversationId: conv?.id ?? null,
    });
  }
}

async function executeActions(lead: Lead, def: FunnelDefinition, contact: Contact, actions: EngineAction[]) {
  const conversation = await db.query.conversations.findFirst({ where: eq(conversations.contactId, contact.id) });
  if (!conversation) return;
  for (const a of actions) {
    switch (a.type) {
      case "send_text":
        await enqueueOut(lead.tenantId, conversation.id, { kind: "text", text: a.text, buttons: a.buttons }, "system");
        break;
      case "send_document":
        await enqueueOut(lead.tenantId, conversation.id, { kind: "document", url: a.url, filename: a.filename, caption: a.caption }, "system");
        break;
      case "send_followup": {
        // WINDOW_RESPECTED: free-form only inside the 24-hour window, template after it.
        const fresh = await db.query.contacts.findFirst({ where: eq(contacts.id, contact.id) });
        if (a.text && fresh && isWindowOpen(fresh.lastInboundAt, new Date())) {
          await enqueueOut(lead.tenantId, conversation.id, { kind: "text", text: a.text }, "system");
        } else if (a.template) {
          await enqueueOut(
            lead.tenantId,
            conversation.id,
            { kind: "template", name: a.template.name, language: a.template.language, params: a.template.params },
            "system",
            { category: a.template.category },
          );
        } else {
          await logEvent(lead, "follow_up_skipped", { reason: "window closed and no template" }, "system");
        }
        break;
      }
      case "schedule_timer": {
        if (env.useInlineQueue()) {
          const dueAt = new Date(Date.now() + a.afterMinutes * 60_000).toISOString();
          const nextFields = { ...(lead.fields ?? {}), _timerStep: a.stepId, _timerDueAt: dueAt };
          await db.update(leads).set({ fields: nextFields }).where(eq(leads.id, lead.id));
        } else {
          const job: TimerJob = { leadId: lead.id, stepId: a.stepId };
          const jobId = timerJobId(lead.id, a.stepId);
          const old = await queue(QUEUE.timers).getJob(jobId);
          if (old) await old.remove().catch(() => undefined);
          await queue(QUEUE.timers).add("timer", job, { jobId, delay: a.afterMinutes * 60_000 });
        }
        break;
      }
      case "cancel_timers":
        await cancelTimers(lead, def);
        break;
      case "notify_team":
        await logEvent(lead, "team_notified", { reason: a.reason }, "system");
        await db.insert(auditLogs).values({ tenantId: lead.tenantId, action: "lead.notify_team", target: lead.id, detail: { reason: a.reason } });
        await dispatchCrmEvent(lead.tenantId, "lead.handover", {
          contact,
          lead,
          conversationId: conversation.id,
        });
        break;
      case "log":
        await logEvent(lead, a.event, a.detail ?? {}, "system");
        break;
    }
  }
}

async function cancelTimers(lead: Lead, def?: FunnelDefinition) {
  if (env.useInlineQueue()) {
    const current = { ...(lead.fields ?? {}) };
    if ("_timerStep" in current || "_timerDueAt" in current) {
      delete current._timerStep;
      delete current._timerDueAt;
      await db.update(leads).set({ fields: current }).where(eq(leads.id, lead.id));
    }
    return;
  }
  const stepIds = def ? Object.keys(def.steps) : [lead.stepId];
  for (const stepId of stepIds) {
    const job = await queue(QUEUE.timers).getJob(timerJobId(lead.id, stepId));
    if (job) await job.remove().catch(() => undefined);
  }
}

/** Serverless cron helper: fires any due follow-up timers stored on active leads. */
export async function processDueInlineTimers(): Promise<number> {
  const active = await db.query.leads.findMany({
    where: and(eq(leads.status, "active"), eq(leads.awaiting, true)),
    limit: 200,
  });
  const now = Date.now();
  let processed = 0;
  for (const lead of active) {
    const fields = lead.fields ?? {};
    const stepId = fields._timerStep;
    const dueAt = fields._timerDueAt ? Date.parse(fields._timerDueAt) : NaN;
    if (!stepId || Number.isNaN(dueAt) || dueAt > now) continue;
    const cleaned = { ...fields };
    delete cleaned._timerStep;
    delete cleaned._timerDueAt;
    await db.update(leads).set({ fields: cleaned }).where(eq(leads.id, lead.id));
    await processTimer({ leadId: lead.id, stepId });
    processed++;
  }
  return processed;
}

async function setConsent(contact: Contact, kind: Contact["consent"], source: string): Promise<Contact> {
  await db.insert(consentEvents).values({ tenantId: contact.tenantId, contactId: contact.id, kind, source });
  const [updated] = await db.update(contacts).set({ consent: kind }).where(eq(contacts.id, contact.id)).returning();
  return updated;
}

async function logEvent(lead: Lead, type: string, payload: Record<string, unknown>, actor: "system" | "contact" | "user") {
  await db.insert(leadEvents).values({ tenantId: lead.tenantId, leadId: lead.id, type, payload, actor });
}

/** Creates the outbound message row (visible in the inbox at once) and queues the send. */
export async function enqueueOut(
  tenantId: string,
  conversationId: string,
  payload: OutboundPayload,
  sentBy: "system" | "user" | "ai",
  meta: { optoutConfirmation?: boolean; category?: string } = {},
) {
  const text =
    payload.kind === "text" ? payload.text : payload.kind === "document" ? (payload.caption ?? payload.filename) : `[template] ${payload.name}`;
  const [msg] = await db
    .insert(messages)
    .values({ tenantId, conversationId, direction: "out", kind: payload.kind, text, payload: { ...payload, ...meta }, status: "queued", sentBy })
    .returning();
  await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
  if (env.useInlineQueue()) {
    await sendQueuedMessage(msg.id).catch(() => undefined);
  } else {
    const job: OutboundJob = { messageId: msg.id };
    await queue(QUEUE.outbound).add("send", job, { jobId: `out-${msg.id}` });
  }
  return msg;
}
