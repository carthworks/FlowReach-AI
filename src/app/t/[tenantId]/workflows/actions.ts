"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLogs } from "@/db/schema";
import { FunnelDefinitionSchema } from "@/engine/types";
import { installTemplate, publishVersion, setActiveFunnel, switchLiveVersion } from "@/services/funnels";

async function requireOwner(tenantId: string) {
  const ctx = await requireTenant(tenantId);
  const isOwner = ctx.user.isAgencyAdmin || ctx.tenant.memberships.some((m) => m.role === "owner");
  if (!isOwner) throw new Error("Only owners can manage workflows");
  return ctx;
}

export interface PublishState {
  ok: boolean;
  message: string | null;
  errors: string[];
}

export async function installTemplateAction(tenantId: string, templateKey: string) {
  const { user, tenant } = await requireOwner(tenantId);
  const created = await installTemplate(
    tenantId,
    templateKey,
    { businessName: tenant.name },
    { activate: true },
  );
  await db.insert(auditLogs).values({
    tenantId,
    actorId: user.id,
    action: "funnel.install",
    target: created.id,
    detail: { templateKey, key: created.key },
  });
  revalidatePath(`/t/${tenantId}/workflows`);
  revalidatePath(`/t/${tenantId}/settings`);
  redirect(`/t/${tenantId}/workflows?id=${created.id}`);
}

export async function activateFunnelAction(tenantId: string, funnelId: string) {
  const { user } = await requireOwner(tenantId);
  const target = await setActiveFunnel(tenantId, funnelId);
  await db.insert(auditLogs).values({
    tenantId,
    actorId: user.id,
    action: "funnel.activate",
    target: funnelId,
    detail: { key: target.key, name: target.name },
  });
  revalidatePath(`/t/${tenantId}/workflows`);
  revalidatePath(`/t/${tenantId}/settings`);
}

export async function publishFunnelAction(
  tenantId: string,
  funnelId: string,
  _prev: PublishState,
  form: FormData,
): Promise<PublishState> {
  try {
    const { user } = await requireOwner(tenantId);
    const raw = String(form.get("definitionJson") ?? "");
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return { ok: false, message: null, errors: ["Invalid JSON payload."] };
    }

    const result = FunnelDefinitionSchema.safeParse(parsedJson);
    if (!result.success) {
      const errors = result.error.issues.map((i) => `${i.path.join(".") || "workflow"}: ${i.message}`);
      return { ok: false, message: null, errors };
    }

    const version = await publishVersion(tenantId, funnelId, result.data, {
      markCustomized: true,
      name: result.data.name,
    });
    await db.insert(auditLogs).values({
      tenantId,
      actorId: user.id,
      action: "funnel.publish",
      target: funnelId,
      detail: { version: version.version, name: result.data.name, steps: Object.keys(result.data.steps).length },
    });
    revalidatePath(`/t/${tenantId}/workflows`);
    revalidatePath(`/t/${tenantId}/settings`);
    return { ok: true, message: `Published version v${version.version}. New leads will use this version immediately.`, errors: [] };
  } catch (e) {
    return { ok: false, message: null, errors: [e instanceof Error ? e.message : "Failed to publish workflow."] };
  }
}

export async function switchVersionAction(tenantId: string, funnelId: string, versionId: string) {
  const { user } = await requireOwner(tenantId);
  const version = await switchLiveVersion(tenantId, funnelId, versionId);
  await db.insert(auditLogs).values({
    tenantId,
    actorId: user.id,
    action: "funnel.rollback",
    target: funnelId,
    detail: { version: version.version, versionId },
  });
  revalidatePath(`/t/${tenantId}/workflows`);
  revalidatePath(`/t/${tenantId}/settings`);
}
