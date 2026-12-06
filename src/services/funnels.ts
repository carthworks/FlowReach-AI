import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { funnels, funnelVersions } from "@/db/schema";
import { FunnelDefinitionSchema, type FunnelDefinition } from "@/engine/types";
import { TEMPLATE_BY_KEY } from "@/engine/templates/catalog";

export async function installTemplate(
  tenantId: string,
  key: string,
  config: Record<string, string> = {},
  options: { activate?: boolean } = {},
) {
  const pack = TEMPLATE_BY_KEY.get(key);
  if (!pack) throw new Error(`Unknown template "${key}"`);

  return db.transaction(async (tx) => {
    const existing = await tx.query.funnels.findFirst({
      where: and(eq(funnels.tenantId, tenantId), eq(funnels.key, pack.key)),
    });
    const uniqueKey = existing ? `${pack.key}-${Date.now().toString(36)}` : pack.key;
    const def: FunnelDefinition = { ...pack.definition, key: uniqueKey };

    if (options.activate) {
      await tx.update(funnels).set({ isActive: false }).where(eq(funnels.tenantId, tenantId));
    }

    const [funnel] = await tx
      .insert(funnels)
      .values({
        tenantId,
        key: uniqueKey,
        name: existing ? `${pack.name} (Copy)` : pack.name,
        isActive: options.activate ?? true,
        config: { ...pack.defaultConfig, ...config },
      })
      .returning();
    const [version] = await tx.insert(funnelVersions).values({ funnelId: funnel.id, version: 1, definition: def }).returning();
    const [updated] = await tx.update(funnels).set({ liveVersionId: version.id }).where(eq(funnels.id, funnel.id)).returning();
    return updated;
  });
}

/** Publishing never edits a live version (PUBLISHED_FUNNEL_IMMUTABLE); it adds the next one. */
export async function publishVersion(
  tenantId: string,
  funnelId: string,
  definition: unknown,
  options: { markCustomized?: boolean; name?: string } = {},
) {
  const def = FunnelDefinitionSchema.parse(definition);
  return db.transaction(async (tx) => {
    const funnel = await tx.query.funnels.findFirst({ where: (f, { and, eq }) => and(eq(f.id, funnelId), eq(f.tenantId, tenantId)) });
    if (!funnel) throw new Error("Funnel not found");
    const [last] = await tx
      .select({ version: funnelVersions.version })
      .from(funnelVersions)
      .where(eq(funnelVersions.funnelId, funnelId))
      .orderBy(desc(funnelVersions.version))
      .limit(1);
    const [version] = await tx
      .insert(funnelVersions)
      .values({ funnelId, version: (last?.version ?? 0) + 1, definition: def })
      .returning();

    const nextConfig = options.markCustomized ? { ...asConfig(funnel.config), _customized: "true" } : funnel.config;
    await tx
      .update(funnels)
      .set({
        liveVersionId: version.id,
        name: options.name?.trim() || def.name || funnel.name,
        config: nextConfig,
      })
      .where(eq(funnels.id, funnelId));
    return version;
  });
}

/** Switches which workflow handles new incoming leads for this tenant. */
export async function setActiveFunnel(tenantId: string, funnelId: string) {
  return db.transaction(async (tx) => {
    const target = await tx.query.funnels.findFirst({
      where: and(eq(funnels.id, funnelId), eq(funnels.tenantId, tenantId)),
    });
    if (!target) throw new Error("Funnel not found");
    await tx.update(funnels).set({ isActive: false }).where(eq(funnels.tenantId, tenantId));
    await tx.update(funnels).set({ isActive: true }).where(eq(funnels.id, funnelId));
    return target;
  });
}

/** Points liveVersionId to an existing immutable historical version. */
export async function switchLiveVersion(tenantId: string, funnelId: string, versionId: string) {
  const funnel = await db.query.funnels.findFirst({
    where: and(eq(funnels.id, funnelId), eq(funnels.tenantId, tenantId)),
  });
  if (!funnel) throw new Error("Funnel not found");
  const version = await db.query.funnelVersions.findFirst({
    where: and(eq(funnelVersions.id, versionId), eq(funnelVersions.funnelId, funnelId)),
  });
  if (!version) throw new Error("Version not found");
  await db
    .update(funnels)
    .set({
      liveVersionId: version.id,
      config: { ...asConfig(funnel.config), _customized: "true" },
    })
    .where(eq(funnels.id, funnelId));
  return version;
}

export function loadDefinition(json: unknown): FunnelDefinition {
  return FunnelDefinitionSchema.parse(json);
}

export function asConfig(json: unknown): Record<string, string> {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v ?? "")]));
}

/**
 * Built-in workflows improve over time. Before a new lead starts, move uncustomized
 * built-in workflows to the latest template version (leads already in progress keep theirs).
 * Customized workflows (edited in the Workflow Editor) are never overwritten.
 */
export async function ensureLatestTemplate(funnel: {
  id: string;
  tenantId: string;
  key: string;
  liveVersionId: string | null;
  config?: Record<string, string> | null;
}) {
  const live = funnel.liveVersionId
    ? await db.query.funnelVersions.findFirst({ where: eq(funnelVersions.id, funnel.liveVersionId) })
    : undefined;
  if (funnel.config?._customized === "true") return live;
  const pack = TEMPLATE_BY_KEY.get(funnel.key);
  if (!pack) return live;
  if (live && JSON.stringify(live.definition) === JSON.stringify(pack.definition)) return live;
  return publishVersion(funnel.tenantId, funnel.id, pack.definition);
}
