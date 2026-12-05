import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { funnels, funnelVersions } from "@/db/schema";
import { FunnelDefinitionSchema, type FunnelDefinition } from "@/engine/types";
import { FUNNEL_TEMPLATES, leadReplyDefaultConfig } from "@/engine/templates/lead-reply";

export async function installTemplate(
  tenantId: string,
  key: keyof typeof FUNNEL_TEMPLATES,
  config: Record<string, string> = {},
) {
  const def = FUNNEL_TEMPLATES[key];
  return db.transaction(async (tx) => {
    const [funnel] = await tx
      .insert(funnels)
      .values({ tenantId, key: def.key, name: def.name, config: { ...leadReplyDefaultConfig, ...config } })
      .returning();
    const [version] = await tx.insert(funnelVersions).values({ funnelId: funnel.id, version: 1, definition: def }).returning();
    const [updated] = await tx.update(funnels).set({ liveVersionId: version.id }).where(eq(funnels.id, funnel.id)).returning();
    return updated;
  });
}

/** Publishing never edits a live version (PUBLISHED_FUNNEL_IMMUTABLE); it adds the next one. */
export async function publishVersion(tenantId: string, funnelId: string, definition: unknown) {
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
    await tx.update(funnels).set({ liveVersionId: version.id }).where(eq(funnels.id, funnelId));
    return version;
  });
}

export function loadDefinition(json: unknown): FunnelDefinition {
  return FunnelDefinitionSchema.parse(json);
}

export function asConfig(json: unknown): Record<string, string> {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v ?? "")]));
}
