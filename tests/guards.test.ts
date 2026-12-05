import { describe, expect, it } from "vitest";
import { canSend, detectConsentKeyword, isWindowOpen } from "@/engine/guards";

const now = new Date("2026-12-06T10:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

describe("WINDOW_RESPECTED", () => {
  it("allows free-form messages inside the 24-hour window", () => {
    expect(canSend({ kind: "freeform" }, { consent: "implied", lastInboundAt: hoursAgo(23), now }).ok).toBe(true);
  });
  it("blocks free-form messages after 24 hours", () => {
    const r = canSend({ kind: "freeform" }, { consent: "opted_in", lastInboundAt: hoursAgo(25), now });
    expect(r.ok).toBe(false);
  });
  it("treats a contact who never wrote as outside the window", () => {
    expect(isWindowOpen(null, now)).toBe(false);
  });
});

describe("NO_SEND_WITHOUT_CONSENT", () => {
  it("blocks marketing templates without explicit opt-in", () => {
    expect(canSend({ kind: "template", category: "marketing" }, { consent: "implied", lastInboundAt: null, now }).ok).toBe(false);
  });
  it("allows marketing templates with explicit opt-in", () => {
    expect(canSend({ kind: "template", category: "marketing" }, { consent: "opted_in", lastInboundAt: null, now }).ok).toBe(true);
  });
  it("allows utility templates for a contact who started the chat", () => {
    expect(canSend({ kind: "template", category: "utility" }, { consent: "implied", lastInboundAt: hoursAgo(30), now }).ok).toBe(true);
  });
  it("blocks any template when no consent is recorded", () => {
    expect(canSend({ kind: "template", category: "utility" }, { consent: "unknown", lastInboundAt: null, now }).ok).toBe(false);
  });
});

describe("OPT_OUT_IS_FINAL", () => {
  it("blocks every message type after opt-out except the confirmation", () => {
    const c = { consent: "opted_out" as const, lastInboundAt: hoursAgo(1), now };
    expect(canSend({ kind: "freeform" }, c).ok).toBe(false);
    expect(canSend({ kind: "template", category: "utility" }, c).ok).toBe(false);
    expect(canSend({ kind: "optout_confirmation" }, c).ok).toBe(true);
  });
  it("recognises STOP and START keywords, nothing else", () => {
    expect(detectConsentKeyword(" STOP ")).toBe("stop");
    expect(detectConsentKeyword("unsubscribe")).toBe("stop");
    expect(detectConsentKeyword("start")).toBe("start");
    expect(detectConsentKeyword("please don't stop")).toBeNull();
  });
});
