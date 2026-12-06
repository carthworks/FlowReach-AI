import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { memberships, tenants, users } from "@/db/schema";
import { SESSION_COOKIE, readSession } from "./session";

export const currentUser = cache(async () => {
  const userId = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  return (await db.query.users.findFirst({ where: eq(users.id, userId) })) ?? null;
});

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Tenant scoping for every tenant page and action: agency admins see all
 * clients; everyone else only the clients they are a member of.
 * Deduplicated per request via React.cache so TenantLayout and child pages share one lookup.
 */
export const requireTenant = cache(async (tenantId: string) => {
  const user = await requireUser();
  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    with: { memberships: { where: eq(memberships.userId, user.id) }, waAccount: true },
  });
  if (!tenant || (!user.isAgencyAdmin && tenant.memberships.length === 0)) notFound();
  return { user, tenant };
});
