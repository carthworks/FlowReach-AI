import { z } from "zod";

/** Normalised inbound message, independent of Meta's nested webhook shape. */
export interface InboundMessage {
  waMessageId: string;
  from: string; // contact's WhatsApp id (phone number, digits only)
  profileName?: string;
  timestamp: number; // unix seconds
  type: string;
  text?: string;
  buttonId?: string;
  referral?: { sourceType?: string; headline?: string };
}

export interface StatusUpdate {
  waMessageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  error?: string;
}

export interface ParsedWebhook {
  phoneNumberId: string;
  messages: InboundMessage[];
  statuses: StatusUpdate[];
}

const MessageSchema = z
  .object({
    id: z.string(),
    from: z.string(),
    timestamp: z.string(),
    type: z.string(),
    text: z.object({ body: z.string() }).optional(),
    button: z.object({ text: z.string(), payload: z.string().optional() }).optional(),
    interactive: z
      .object({
        type: z.string(),
        button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
        list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      })
      .optional(),
    referral: z.object({ source_type: z.string().optional(), headline: z.string().optional() }).optional(),
  })
  .passthrough();

const ValueSchema = z
  .object({
    metadata: z.object({ phone_number_id: z.string() }),
    contacts: z.array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string() }).optional() })).optional(),
    messages: z.array(MessageSchema).optional(),
    statuses: z
      .array(
        z.object({
          id: z.string(),
          status: z.string(),
          errors: z.array(z.object({ title: z.string().optional(), message: z.string().optional() })).optional(),
        }),
      )
      .optional(),
  })
  .passthrough();

const PayloadSchema = z.object({
  object: z.string(),
  entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })),
});

/** Turns a Meta webhook body into a list of per-number batches. Unknown parts are ignored. */
export function parseWebhook(body: unknown): ParsedWebhook[] {
  const payload = PayloadSchema.safeParse(body);
  if (!payload.success || payload.data.object !== "whatsapp_business_account") return [];
  const out: ParsedWebhook[] = [];
  for (const entry of payload.data.entry) {
    for (const change of entry.changes) {
      if (change.field !== "messages") continue;
      const v = ValueSchema.safeParse(change.value);
      if (!v.success) continue;
      const names = new Map((v.data.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
      const messages: InboundMessage[] = (v.data.messages ?? []).map((m) => {
        const reply = m.interactive?.button_reply ?? m.interactive?.list_reply;
        return {
          waMessageId: m.id,
          from: m.from,
          profileName: names.get(m.from),
          timestamp: Number(m.timestamp),
          type: m.type,
          text: m.text?.body ?? reply?.title ?? m.button?.text,
          buttonId: reply?.id ?? m.button?.payload,
          referral: m.referral ? { sourceType: m.referral.source_type, headline: m.referral.headline } : undefined,
        };
      });
      const statuses: StatusUpdate[] = (v.data.statuses ?? [])
        .filter((s) => ["sent", "delivered", "read", "failed"].includes(s.status))
        .map((s) => ({
          waMessageId: s.id,
          status: s.status as StatusUpdate["status"],
          error: s.errors?.map((e) => e.message ?? e.title).join("; "),
        }));
      out.push({ phoneNumberId: v.data.metadata.phone_number_id, messages, statuses });
    }
  }
  return out;
}

/** Builds a Meta-shaped payload; used by the simulator so it exercises the real parsing path. */
export function buildSimulatedPayload(input: {
  phoneNumberId: string;
  from: string;
  name?: string;
  text?: string;
  buttonId?: string;
  buttonTitle?: string;
  id: string;
  now?: Date;
}) {
  const ts = String(Math.floor((input.now ?? new Date()).getTime() / 1000));
  const message = input.buttonId
    ? {
        id: input.id,
        from: input.from,
        timestamp: ts,
        type: "interactive",
        interactive: { type: "button_reply", button_reply: { id: input.buttonId, title: input.buttonTitle ?? input.buttonId } },
      }
    : { id: input.id, from: input.from, timestamp: ts, type: "text", text: { body: input.text ?? "" } };
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "simulated",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: input.phoneNumberId, display_phone_number: "simulator" },
              contacts: [{ wa_id: input.from, profile: { name: input.name ?? "" } }],
              messages: [message],
            },
          },
        ],
      },
    ],
  };
}
