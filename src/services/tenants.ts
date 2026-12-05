import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, memberships, tenants, waAccounts } from "@/db/schema";
import { installTemplate } from "./funnels";

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40) || "client";
}

/** Onboards a client: tenant, mock WhatsApp number, Lead Reply funnel, owner membership. */
export async function createTenant(input: { name: string; industry?: string; ownerUserId: string; slug?: string }) {
  let slug = input.slug ?? slugify(input.name);
  const taken = await db.query.tenants.findFirst({ where: eq(tenants.slug, slug) });
  if (taken) slug = `${slug}-${Date.now().toString(36)}`;

  const tenant = await db.transaction(async (tx) => {
    const [t] = await tx.insert(tenants).values({ name: input.name, slug, industry: input.industry || null }).returning();
    await tx.insert(waAccounts).values({ tenantId: t.id, mode: "mock", phoneNumberId: `mock-${slug}` });
    await tx.insert(memberships).values({ userId: input.ownerUserId, tenantId: t.id, role: "owner" });
    return t;
  });
  await installTemplate(tenant.id, "lead-reply", { businessName: input.name });
  await db.insert(auditLogs).values({ tenantId: tenant.id, actorId: input.ownerUserId, action: "tenant.create", target: tenant.id });
  return tenant;
}
