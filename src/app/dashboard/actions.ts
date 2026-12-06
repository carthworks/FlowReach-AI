"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createTenant } from "@/services/tenants";

export interface CreateClientState {
  error: string | null;
}

export async function createClient(_prev: CreateClientState, form: FormData): Promise<CreateClientState> {
  let tenantId: string;
  let waMode: "mock" | "live" = "mock";
  try {
    const user = await requireUser();
    if (!user.isAgencyAdmin) return { error: "Only agency admins can add clients." };

    const name = String(form.get("name") ?? "").trim();
    if (name.length < 2) return { error: "Client name must be at least 2 characters." };

    waMode = form.get("waMode") === "live" ? "live" : "mock";
    const createOwner = form.get("createClientOwner") === "on";

    const tenant = await createTenant({
      name,
      industry: String(form.get("industry") ?? "").trim(),
      ownerUserId: user.id,
      templateKey: String(form.get("templateKey") ?? "lead-reply").trim(),
      businessName: String(form.get("businessName") ?? "").trim(),
      docBtn: String(form.get("docBtn") ?? "").trim(),
      priceListUrl: String(form.get("priceListUrl") ?? "").trim(),
      displayPhone: String(form.get("displayPhone") ?? "").trim(),
      waMode,
      phoneNumberId: String(form.get("phoneNumberId") ?? "").trim(),
      wabaId: String(form.get("wabaId") ?? "").trim(),
      accessToken: String(form.get("accessToken") ?? "").trim(),
      clientOwner: createOwner
        ? {
            name: String(form.get("ownerName") ?? "").trim(),
            email: String(form.get("ownerEmail") ?? "").trim(),
            password: String(form.get("ownerPassword") ?? ""),
          }
        : undefined,
    });
    tenantId = tenant.id;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create client." };
  }

  revalidatePath("/dashboard");
  redirect(waMode === "live" ? `/t/${tenantId}/inbox` : `/t/${tenantId}/simulator`);
}
