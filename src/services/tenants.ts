import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, memberships, tenants, users, waAccounts } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";
import { installTemplate } from "./funnels";

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40) || "client";
}

export interface CreateTenantInput {
  name: string;
  industry?: string;
  ownerUserId: string;
  slug?: string;
  templateKey?: string;
  businessName?: string;
  docBtn?: string;
  priceListUrl?: string;
  displayPhone?: string;
  waMode?: "mock" | "live";
  phoneNumberId?: string;
  wabaId?: string;
  accessToken?: string;
  clientOwner?: {
    name: string;
    email: string;
    password: string;
  };
}

/**
 * Onboards a client: tenant, WhatsApp account (mock or live), chosen industry funnel,
 * agency owner membership, and optional client-owner portal account.
 */
export async function createTenant(input: CreateTenantInput) {
  let slug = input.slug ?? slugify(input.name);
  const taken = await db.query.tenants.findFirst({ where: eq(tenants.slug, slug) });
  if (taken) slug = `${slug}-${Date.now().toString(36)}`;

  const mode = input.waMode === "live" ? "live" : "mock";
  if (mode === "live") {
    if (!input.phoneNumberId || !/^\d{6,}$/.test(input.phoneNumberId)) {
      throw new Error("Enter the numeric Phone number ID from Meta for Live mode.");
    }
    if (!input.accessToken) {
      throw new Error("A permanent Meta access token is required for Live mode.");
    }
  }
  if (input.priceListUrl && !/^https:\/\//.test(input.priceListUrl)) {
    throw new Error("Brochure / Price list link must start with https://");
  }

  let clientOwnerHash: string | null = null;
  const clientEmail = input.clientOwner?.email.trim().toLowerCase();
  if (input.clientOwner) {
    if (!clientEmail || !clientEmail.includes("@")) throw new Error("Enter a valid client owner email.");
    if (input.clientOwner.password.length < 8) throw new Error("Client owner password must be at least 8 characters.");
    const exists = await db.query.users.findFirst({ where: eq(users.email, clientEmail) });
    if (exists) throw new Error(`A user with email "${clientEmail}" already exists.`);
    clientOwnerHash = await bcrypt.hash(input.clientOwner.password, 10);
  }

  const tenant = await db.transaction(async (tx) => {
    const [t] = await tx
      .insert(tenants)
      .values({ name: input.name, slug, industry: input.industry || null })
      .returning();

    await tx.insert(waAccounts).values({
      tenantId: t.id,
      mode,
      phoneNumberId: mode === "live" ? input.phoneNumberId! : `mock-${slug}`,
      wabaId: input.wabaId?.trim() || null,
      displayPhone: input.displayPhone?.trim() || null,
      accessTokenEnc: mode === "live" && input.accessToken ? encryptSecret(input.accessToken) : null,
    });

    await tx.insert(memberships).values({ userId: input.ownerUserId, tenantId: t.id, role: "owner" });

    if (input.clientOwner && clientEmail && clientOwnerHash) {
      const [owner] = await tx
        .insert(users)
        .values({
          email: clientEmail,
          name: input.clientOwner.name.trim() || input.name,
          isAgencyAdmin: false,
          passwordHash: clientOwnerHash,
        })
        .returning();
      await tx.insert(memberships).values({ userId: owner.id, tenantId: t.id, role: "owner" });
    }

    return t;
  });

  const config: Record<string, string> = {
    businessName: input.businessName?.trim() || input.name,
  };
  if (input.docBtn?.trim()) config.docBtn = input.docBtn.trim().slice(0, 20);
  if (input.priceListUrl?.trim()) config.priceListUrl = input.priceListUrl.trim();

  await installTemplate(tenant.id, input.templateKey || "lead-reply", config, { activate: true });
  await db.insert(auditLogs).values({
    tenantId: tenant.id,
    actorId: input.ownerUserId,
    action: "tenant.create",
    target: tenant.id,
    detail: {
      industry: input.industry || null,
      templateKey: input.templateKey || "lead-reply",
      waMode: mode,
      clientOwnerCreated: Boolean(input.clientOwner),
    },
  });
  return tenant;
}
