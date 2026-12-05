import { UnrecoverableError } from "bullmq";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { messages } from "@/db/schema";
import { env } from "@/lib/env";
import { decryptSecret } from "@/lib/crypto";
import { canSend, type OutboundKind } from "@/engine/guards";
import { CloudApiSender, MockSender, WhatsAppApiError, type OutboundPayload, type WhatsAppSender } from "@/whatsapp/sender";

async function mark(id: string, data: Partial<typeof messages.$inferInsert>) {
  await db.update(messages).set(data).where(eq(messages.id, id));
}

/** Worker: send one queued message, after the send rules pass. */
export async function sendQueuedMessage(messageId: string): Promise<void> {
  const msg = await db.query.messages.findFirst({
    where: eq(messages.id, messageId),
    with: { conversation: { with: { contact: true, tenant: { with: { waAccount: true } } } } },
  });
  if (!msg || msg.direction !== "out" || msg.status !== "queued") return;

  const contact = msg.conversation.contact;
  const account = msg.conversation.tenant.waAccount;
  const payload = msg.payload as unknown as OutboundPayload & { optoutConfirmation?: boolean; category?: string };

  const kind: OutboundKind = payload.optoutConfirmation
    ? { kind: "optout_confirmation" }
    : payload.kind === "template"
      ? { kind: "template", category: payload.category === "marketing" ? "marketing" : "utility" }
      : { kind: "freeform" };

  const verdict = canSend(kind, { consent: contact.consent, lastInboundAt: contact.lastInboundAt, now: new Date() });
  if (!verdict.ok) return mark(msg.id, { status: "blocked", error: verdict.reason });
  if (!account) return mark(msg.id, { status: "failed", error: "No WhatsApp number connected" });

  let sender: WhatsAppSender;
  if (account.mode === "live") {
    if (!account.accessTokenEnc) return mark(msg.id, { status: "failed", error: "Live mode without access token" });
    sender = new CloudApiSender(account.phoneNumberId, decryptSecret(account.accessTokenEnc), env.waGraphVersion());
  } else {
    sender = new MockSender();
  }

  try {
    const { waMessageId } = await sender.send(contact.waId, payload);
    await mark(msg.id, { status: "sent", waMessageId, error: null });
  } catch (e) {
    if (e instanceof WhatsAppApiError && e.retryable) throw e; // BullMQ retries with backoff
    const error = e instanceof Error ? e.message : String(e);
    await mark(msg.id, { status: "failed", error });
    throw new UnrecoverableError(error);
  }
}
