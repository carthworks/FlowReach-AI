"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditLogs, conversations, leads } from "@/db/schema";
import { enqueueOut } from "@/services/automation";

async function loadConversation(tenantId: string, conversationId: string) {
  const { user } = await requireTenant(tenantId);
  const conversation = await db.query.conversations.findFirst({
    where: and(eq(conversations.id, conversationId), eq(conversations.tenantId, tenantId)),
  });
  if (!conversation) throw new Error("Conversation not found");
  return { user, conversation };
}

/** A team reply takes the chat over, so automation doesn't talk over the person. */
export async function sendReply(tenantId: string, conversationId: string, form: FormData) {
  const text = String(form.get("text") ?? "").trim();
  if (!text) return;
  const { user, conversation } = await loadConversation(tenantId, conversationId);
  await db.update(conversations).set({ humanTakeover: true }).where(eq(conversations.id, conversation.id));
  await enqueueOut(tenantId, conversation.id, { kind: "text", text }, "user");
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "inbox.reply", target: conversation.id });
  revalidatePath(`/t/${tenantId}/inbox`);
}

export async function takeOver(tenantId: string, conversationId: string) {
  const { user, conversation } = await loadConversation(tenantId, conversationId);
  await db.update(conversations).set({ humanTakeover: true }).where(eq(conversations.id, conversation.id));
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "inbox.take_over", target: conversation.id });
  revalidatePath(`/t/${tenantId}/inbox`);
}

/** Hands the chat back: the next message from the contact restarts the workflow. */
export async function handBack(tenantId: string, conversationId: string) {
  const { user, conversation } = await loadConversation(tenantId, conversationId);
  await db.update(conversations).set({ humanTakeover: false }).where(eq(conversations.id, conversation.id));
  await db
    .update(leads)
    .set({ status: "done", awaiting: false })
    .where(and(eq(leads.tenantId, tenantId), eq(leads.contactId, conversation.contactId), eq(leads.status, "handover")));
  await db.insert(auditLogs).values({ tenantId, actorId: user.id, action: "inbox.hand_back", target: conversation.id });
  revalidatePath(`/t/${tenantId}/inbox`);
}
