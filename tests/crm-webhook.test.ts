import { describe, expect, it } from "vitest";
import { buildCrmPayload, cleanLeadFields, signWebhookPayload } from "@/services/crm-webhook";

describe("CRM outbound webhook helpers", () => {
  it("signs payloads deterministically with sha256 HMAC", () => {
    const sig1 = signWebhookPayload('{"hello":"world"}', "top-secret");
    const sig2 = signWebhookPayload('{"hello":"world"}', "top-secret");
    const sigOther = signWebhookPayload('{"hello":"world"}', "wrong-secret");

    expect(sig1).toMatch(/^sha256=[a-f0-9]{64}$/);
    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sigOther);
  });

  it("strips internal _timer* keys from lead fields before sending to CRM", () => {
    const cleaned = cleanLeadFields({
      preferred_time: "Tomorrow 11 AM",
      _timerStep: "welcome",
      _timerDueAt: "2026-12-06T12:00:00.000Z",
    });
    expect(cleaned).toEqual({ preferred_time: "Tomorrow 11 AM" });
  });

  it("builds a complete CRM payload with inboxUrl", () => {
    const payload = buildCrmPayload({
      event: "lead.handover",
      tenant: { id: "t1", name: "City Care", slug: "city-care", industry: "Clinics & Diagnostics" },
      contact: { waId: "919800000001", name: "Priya", consent: "implied" },
      lead: {
        id: "l1",
        status: "handover",
        stepId: "call_booked",
        score: 50,
        source: "whatsapp",
        fields: { preferred_time: "Tomorrow 11 AM", _timerStep: "ask_time" },
      },
      conversationId: "c1",
    });

    expect(payload.event).toBe("lead.handover");
    expect(payload.lead.fields).toEqual({ preferred_time: "Tomorrow 11 AM" });
    expect(payload.inboxUrl).toMatch(/\/t\/t1\/inbox\?c=c1$/);
  });
});
