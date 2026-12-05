import { randomUUID } from "node:crypto";
import type { Button } from "@/engine/types";

export type OutboundPayload =
  | { kind: "text"; text: string; buttons?: Button[] }
  | { kind: "document"; url: string; filename: string; caption?: string }
  | { kind: "template"; name: string; language: string; params: string[] };

export interface SendResult {
  waMessageId: string;
}

export interface WhatsAppSender {
  send(to: string, payload: OutboundPayload): Promise<SendResult>;
}

/** Mock mode: nothing leaves the server; the message appears in the inbox and simulator. */
export class MockSender implements WhatsAppSender {
  async send(): Promise<SendResult> {
    return { waMessageId: `mock.${randomUUID()}` };
  }
}

export class WhatsAppApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** Official Meta WhatsApp Cloud API. */
export class CloudApiSender implements WhatsAppSender {
  constructor(
    private readonly phoneNumberId: string,
    private readonly accessToken: string,
    private readonly graphVersion = "v21.0",
  ) {}

  async send(to: string, payload: OutboundPayload): Promise<SendResult> {
    const res = await fetch(`https://graph.facebook.com/${this.graphVersion}/${this.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(toCloudApiBody(to, payload)),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number };
    };
    if (!res.ok || !json.messages?.[0]?.id) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new WhatsAppApiError(json.error?.message ?? `WhatsApp API error ${res.status}`, res.status, retryable);
    }
    return { waMessageId: json.messages[0].id };
  }
}

export function toCloudApiBody(to: string, p: OutboundPayload): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (p.kind === "document") {
    return { ...base, type: "document", document: { link: p.url, filename: p.filename, caption: p.caption } };
  }
  if (p.kind === "template") {
    return {
      ...base,
      type: "template",
      template: {
        name: p.name,
        language: { code: p.language },
        components: p.params.length
          ? [{ type: "body", parameters: p.params.map((text) => ({ type: "text", text })) }]
          : undefined,
      },
    };
  }
  if (p.buttons?.length) {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: p.text.slice(0, 1024) },
        action: { buttons: p.buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) },
      },
    };
  }
  return { ...base, type: "text", text: { body: p.text.slice(0, 4096), preview_url: true } };
}
