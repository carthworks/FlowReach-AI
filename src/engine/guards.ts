/**
 * Send rules every outbound message must pass. One place, so the invariants
 * WINDOW_RESPECTED, NO_SEND_WITHOUT_CONSENT and OPT_OUT_IS_FINAL hold everywhere.
 */
export type Consent = "unknown" | "implied" | "opted_in" | "opted_out";

export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface SendContext {
  consent: Consent;
  lastInboundAt: Date | null;
  now: Date;
}

export type OutboundKind =
  | { kind: "freeform" }
  | { kind: "template"; category: "utility" | "marketing" | "authentication" }
  | { kind: "optout_confirmation" };

export type GuardResult = { ok: true } | { ok: false; reason: string };

export function isWindowOpen(lastInboundAt: Date | null, now: Date): boolean {
  if (!lastInboundAt) return false;
  return now.getTime() - lastInboundAt.getTime() < SERVICE_WINDOW_MS;
}

export function canSend(msg: OutboundKind, ctx: SendContext): GuardResult {
  if (msg.kind === "optout_confirmation") return { ok: true };
  if (ctx.consent === "opted_out") return { ok: false, reason: "OPT_OUT_IS_FINAL: contact opted out" };

  if (msg.kind === "freeform") {
    return isWindowOpen(ctx.lastInboundAt, ctx.now)
      ? { ok: true }
      : { ok: false, reason: "WINDOW_RESPECTED: 24-hour window closed; use an approved template" };
  }

  // Templates can go outside the window, but only with consent.
  if (msg.category === "marketing" && ctx.consent !== "opted_in") {
    return { ok: false, reason: "NO_SEND_WITHOUT_CONSENT: marketing needs explicit opt-in" };
  }
  if (ctx.consent === "unknown") {
    return { ok: false, reason: "NO_SEND_WITHOUT_CONSENT: no consent recorded" };
  }
  return { ok: true };
}

const STOP_WORDS = ["stop", "unsubscribe", "opt out", "optout", "stop all"];
const START_WORDS = ["start", "subscribe", "opt in", "optin"];

export function detectConsentKeyword(text: string | undefined): "stop" | "start" | null {
  if (!text) return null;
  const t = text.trim().toLowerCase();
  if (STOP_WORDS.includes(t)) return "stop";
  if (START_WORDS.includes(t)) return "start";
  return null;
}
