"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createTenant } from "@/services/tenants";

export async function createClient(form: FormData) {
  const user = await requireUser();
  if (!user.isAgencyAdmin) throw new Error("Only agency admins can add clients");
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2) throw new Error("Client name is required");
  const tenant = await createTenant({ name, industry: String(form.get("industry") ?? ""), ownerUserId: user.id });
  redirect(`/t/${tenant.id}/simulator`);
}
