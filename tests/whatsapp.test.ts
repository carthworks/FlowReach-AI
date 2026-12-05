import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMetaSignature } from "@/lib/crypto";
import { buildSimulatedPayload, parseWebhook } from "@/whatsapp/webhook";
import { toCloudApiBody } from "@/whatsapp/sender";

describe("webhook signature (X-Hub-Signature-256)", () => {
  const secret = "app-secret";
  const body = JSON.stringify({ hello: "world" });
  const sig = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

  it("accepts a correct signature", () => expect(verifyMetaSignature(body, sig, secret)).toBe(true));
  it("rejects a tampered body", () => expect(verifyMetaSignature(body + " ", sig, secret)).toBe(false));
  it("rejects a missing header or secret", () => {
    expect(verifyMetaSignature(body, null, secret)).toBe(false);
    expect(verifyMetaSignature(body, sig, "")).toBe(false);
  });
});

describe("webhook parsing", () => {
  it("parses a text message with the contact's profile name", () => {
    const [b] = parseWebhook(buildSimulatedPayload({ phoneNumberId: "123", from: "919800000000", name: "Ramesh", text: "Hi", id: "wamid.1" }));
    expect(b.phoneNumberId).toBe("123");
    expect(b.messages[0]).toMatchObject({ waMessageId: "wamid.1", from: "919800000000", profileName: "Ramesh", text: "Hi" });
  });

  it("parses a button reply into buttonId and title", () => {
    const [b] = parseWebhook(
      buildSimulatedPayload({ phoneNumberId: "123", from: "91", buttonId: "price", buttonTitle: "Send Price List", id: "wamid.2" }),
    );
    expect(b.messages[0]).toMatchObject({ buttonId: "price", text: "Send Price List", type: "interactive" });
  });

  it("parses delivery statuses and ignores unknown payloads", () => {
    const body = {
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "1" }, statuses: [{ id: "wamid.9", status: "read" }] } }] }],
    };
    expect(parseWebhook(body)[0].statuses).toEqual([{ waMessageId: "wamid.9", status: "read", error: undefined }]);
    expect(parseWebhook({ object: "page", entry: [] })).toEqual([]);
    expect(parseWebhook("nonsense")).toEqual([]);
  });
});

describe("Cloud API payloads", () => {
  it("sends reply buttons as an interactive message", () => {
    const b = toCloudApiBody("91", { kind: "text", text: "Pick", buttons: [{ id: "a", title: "A" }] });
    expect(b).toMatchObject({ type: "interactive", interactive: { type: "button", action: { buttons: [{ type: "reply", reply: { id: "a", title: "A" } }] } } });
  });
  it("sends templates with body parameters", () => {
    const b = toCloudApiBody("91", { kind: "template", name: "lead_follow_up", language: "en", params: ["Ramesh"] });
    expect(b).toMatchObject({ type: "template", template: { name: "lead_follow_up", language: { code: "en" } } });
  });
});
