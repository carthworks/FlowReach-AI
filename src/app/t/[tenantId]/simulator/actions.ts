"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth";
import { handleWebhookBody } from "@/services/automation";
import { buildSimulatedPayload } from "@/whatsapp/webhook";

/** Sends a fake customer message through the real webhook parsing and queue path. */
export async function simulateInbound(tenantId: string, form: FormData) {
  const { tenant } = await requireTenant(tenantId);
  if (!tenant.waAccount || tenant.waAccount.mode !== "mock") {
    throw new Error("The simulator only runs in mock mode, so no real number receives test messages.");
  }
  const phone = String(form.get("phone") ?? "").replace(/\D/g, "") || "919800000001";
  const name = String(form.get("name") ?? "").trim() || "Test Customer";
  const buttonId = String(form.get("buttonId") ?? "") || undefined;
  const buttonTitle = String(form.get("buttonTitle") ?? "") || undefined;
  const text = String(form.get("text") ?? "").trim();
  if (!buttonId && !text) return;

  await handleWebhookBody(
    buildSimulatedPayload({
      phoneNumberId: tenant.waAccount.phoneNumberId,
      from: phone,
      name,
      text,
      buttonId,
      buttonTitle,
      id: `wamid.sim.${randomUUID()}`,
    }),
  );
  revalidatePath(`/t/${tenantId}/simulator`);
}
