"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { auditLogs, funnels, waAccounts } from "@/db/schema";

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
  for (const key of ["businessName", "priceListUrl"]) {
    const v = String(form.get(key) ?? "").trim();
    if (v) config[key] = v;
  }
  if (config.priceListUrl && !/^https:\/\//.test(config.priceListUrl)) throw new Error("Price list link must start with https://");
  await db.update(funnels).set({ config, isActive: form.get("isActive") === "on" }).where(eq(funnels.id, funnel.id));
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "funnel.config", target: funnel.id, detail: config });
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
