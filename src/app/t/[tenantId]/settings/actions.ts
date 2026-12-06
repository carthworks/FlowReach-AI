"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { auditLogs, crmWebhooks, documents, funnels, waAccounts, type Document } from "@/db/schema";
import { MAX_DOCS_PER_REPLY, createDocument, removeDocument } from "@/services/documents";
import { ensureLatestTemplate } from "@/services/funnels";
import { CRM_EVENTS, sendTestCrmWebhook } from "@/services/crm-webhook";

const CATEGORIES: Document["category"][] = ["price_list", "product_catalogue", "marketing_deck", "brochure", "other"];

async function requireOwner(tenantId: string) {
  const ctx = await requireTenant(tenantId);
  const isOwner = ctx.user.isAgencyAdmin || ctx.tenant.memberships.some((m) => m.role === "owner");
  if (!isOwner) throw new Error("Only owners can change settings");
  return ctx;
}

export async function saveFunnelConfig(tenantId: string, funnelId: string, form: FormData) {
  const { user } = await requireOwner(tenantId);
  const funnel = await db.query.funnels.findFirst({ where: and(eq(funnels.id, funnelId), eq(funnels.tenantId, tenantId)) });
  if (!funnel) throw new Error("Workflow not found");

  const config = { ...funnel.config };
  const businessName = String(form.get("businessName") ?? "").trim();
  if (businessName) config.businessName = businessName.slice(0, 80);

  const docBtn = String(form.get("docBtn") ?? "").trim();
  if (docBtn) {
    if (docBtn.length > 20) throw new Error("The button label can be at most 20 characters (a WhatsApp limit).");
    config.docBtn = docBtn;
  }

  // Which library documents to post, kept in the order they are listed on the page.
  const chosen = form.getAll("documentIds").map(String);
  if (chosen.length > MAX_DOCS_PER_REPLY) throw new Error(`Choose up to ${MAX_DOCS_PER_REPLY} documents per reply.`);
  const owned = chosen.length
    ? await db.query.documents.findMany({ where: eq(documents.tenantId, tenantId) })
    : [];
  const ownedIds = new Set(owned.map((d) => d.id));
  config.documentIds = chosen.filter((id) => ownedIds.has(id)).join(",");

  const link = String(form.get("priceListUrl") ?? "").trim();
  if (link && !/^https:\/\//.test(link)) throw new Error("The external link must start with https://");
  config.priceListUrl = link;

  await db.update(funnels).set({ config, isActive: form.get("isActive") === "on" }).where(eq(funnels.id, funnel.id));

  // Bring older clients onto the latest version of the built-in workflow (adds a new version; old ones stay).
  await ensureLatestTemplate(funnel);

  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "funnel.config", target: funnel.id, detail: config });
  revalidatePath(`/t/${tenantId}/settings`);
}

export async function uploadDocument(tenantId: string, _prev: string | null, form: FormData): Promise<string | null> {
  const { user } = await requireOwner(tenantId);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return "Choose a PDF file to upload.";
  const title = String(form.get("title") ?? "").trim() || file.name.replace(/\.pdf$/i, "");
  const categoryInput = String(form.get("category") ?? "other") as Document["category"];
  const category = CATEGORIES.includes(categoryInput) ? categoryInput : "other";
  let doc: Document;
  try {
    doc = await createDocument({ tenantId, title, category, data: Buffer.from(await file.arrayBuffer()), uploadedBy: user.id });
  } catch (e) {
    return e instanceof Error ? e.message : "Upload failed.";
  }
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "document.upload", target: doc.id, detail: { title: doc.title, category } });
  revalidatePath(`/t/${tenantId}/settings`);
  return null;
}

export async function deleteDocument(tenantId: string, documentId: string) {
  const { user } = await requireOwner(tenantId);
  const doc = await removeDocument(tenantId, documentId);
  if (!doc) return;
  // Stop sending it in any workflow.
  const list = await db.query.funnels.findMany({ where: eq(funnels.tenantId, tenantId) });
  for (const f of list) {
    const ids = (f.config.documentIds ?? "").split(",").filter((id) => id && id !== documentId);
    if (ids.join(",") !== (f.config.documentIds ?? "")) {
      await db.update(funnels).set({ config: { ...f.config, documentIds: ids.join(",") } }).where(eq(funnels.id, f.id));
    }
  }
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "document.delete", target: documentId, detail: { title: doc.title } });
  revalidatePath(`/t/${tenantId}/settings`);
}

export async function saveWhatsApp(tenantId: string, form: FormData) {
  const { user, tenant } = await requireOwner(tenantId);
  const mode = form.get("mode") === "live" ? "live" : "mock";
  const phoneNumberId = String(form.get("phoneNumberId") ?? "").trim();
  const token = String(form.get("accessToken") ?? "").trim();
  const current = tenant.waAccount;

  if (mode === "live") {
    if (!/^\d{6,}$/.test(phoneNumberId)) throw new Error("Enter the numeric Phone number ID from Meta");
    if (!token && !current?.accessTokenEnc) throw new Error("An access token is required for live mode");
  }
  const data = {
    mode,
    phoneNumberId: mode === "live" ? phoneNumberId : `mock-${tenant.slug}`,
    wabaId: String(form.get("wabaId") ?? "").trim() || null,
    displayPhone: String(form.get("displayPhone") ?? "").trim() || null,
    ...(token ? { accessTokenEnc: encryptSecret(token) } : {}),
  } as const;
  await db.insert(waAccounts).values({ tenantId, ...data }).onConflictDoUpdate({ target: waAccounts.tenantId, set: data });
  // Never log the token itself.
  await db.insert(auditLogs).values({
    tenantId,
    actorId: user.id,
    action: "whatsapp.connect",
    detail: { mode, phoneNumberId: data.phoneNumberId, tokenChanged: Boolean(token) },
  });
  revalidatePath(`/t/${tenantId}`, "layout");
}

export interface CrmActionState {
  ok: boolean;
  message: string | null;
  error: string | null;
}

const VALID_CRM_EVENTS = new Set<string>(CRM_EVENTS.map((e) => e.id));

export async function saveCrmWebhook(
  tenantId: string,
  _prev: CrmActionState,
  form: FormData,
): Promise<CrmActionState> {
  try {
    const { user } = await requireOwner(tenantId);
    const url = String(form.get("url") ?? "").trim();
    const secret = String(form.get("secret") ?? "").trim();
    const enabled = form.get("enabled") === "on";
    const events = form
      .getAll("events")
      .map(String)
      .filter((e) => VALID_CRM_EVENTS.has(e));

    if (!url) {
      await db.delete(crmWebhooks).where(eq(crmWebhooks.tenantId, tenantId));
      await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "crm.webhook.remove" });
      revalidatePath(`/t/${tenantId}/settings`);
      return { ok: true, message: "CRM webhook disconnected.", error: null };
    }
    if (!/^https:\/\//.test(url)) {
      return { ok: false, message: null, error: "CRM Webhook URL must start with https://" };
    }
    if (events.length === 0) {
      return { ok: false, message: null, error: "Select at least one event to forward." };
    }

    const data = {
      url,
      enabled,
      events,
      ...(secret ? { secretEnc: encryptSecret(secret) } : {}),
    };
    await db
      .insert(crmWebhooks)
      .values({ tenantId, ...data })
      .onConflictDoUpdate({ target: crmWebhooks.tenantId, set: data });

    await db.insert(auditLogs).values({
      tenantId,
      actorId: user.id,
      action: "crm.webhook.save",
      detail: { url, enabled, events, secretChanged: Boolean(secret) },
    });
    revalidatePath(`/t/${tenantId}/settings`);
    return { ok: true, message: "CRM webhook saved.", error: null };
  } catch (e) {
    return { ok: false, message: null, error: e instanceof Error ? e.message : "Could not save CRM webhook." };
  }
}

export async function testCrmWebhookAction(
  tenantId: string,
  _prev: CrmActionState,
): Promise<CrmActionState> {
  try {
    await requireOwner(tenantId);
    const res = await sendTestCrmWebhook(tenantId);
    revalidatePath(`/t/${tenantId}/settings`);
    if (res.ok) {
      return { ok: true, message: `Test event delivered (HTTP ${res.status}).`, error: null };
    }
    return { ok: false, message: null, error: res.error ?? "Delivery failed." };
  } catch (e) {
    return { ok: false, message: null, error: e instanceof Error ? e.message : "Test failed." };
  }
}
