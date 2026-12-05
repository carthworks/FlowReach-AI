import { FunnelDefinitionSchema, type FunnelDefinition } from "../types";

/**
 * "Lead Reply" — the generic workflow shown first on the services page:
 * instant reply → price list or call booking → team alerted, with a follow-up nudge.
 */
export const leadReplyTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "lead-reply",
  name: "Lead Reply",
  start: "welcome",
  handoverStep: "handover",
  steps: {
    welcome: {
      kind: "ask",
      text:
        "Hi {{name}}, thanks for your enquiry with {{config.businessName}}!\n\nWould you like our details now, or a quick call with our team?",
      buttons: [
        { id: "price", title: "{{config.docBtn}}" },
        { id: "call", title: "Book a Call" },
        { id: "human", title: "Talk to our team" },
      ],
      routes: { price: "send_price", call: "ask_time", human: "handover" },
      score: 10,
      followUp: {
        afterMinutes: 60,
        text: "Hi {{name}}, just checking in: would you like our details or a quick call?",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    send_price: {
      kind: "send",
      text: "Here are the details you asked for.",
      sendDocuments: true,
      document: { url: "{{config.priceListUrl}}", filename: "Price-List.pdf" },
      score: 10,
      next: "after_price",
    },
    after_price: {
      kind: "ask",
      text: "Anything else I can help with?",
      buttons: [
        { id: "call", title: "Book a Call" },
        { id: "done", title: "That's all, thanks" },
      ],
      routes: { call: "ask_time", done: "thanks" },
    },
    ask_time: {
      kind: "ask",
      text: "Sure! Which day and time suits you for a call? For example: \"Tomorrow 11 AM\".",
      saveAs: "preferred_time",
      next: "call_booked",
      followUp: {
        afterMinutes: 120,
        text: "Hi {{name}}, what time works best for your call?",
      },
    },
    call_booked: {
      kind: "send",
      text: "Thanks {{name}}! We've noted \"{{fields.preferred_time}}\". Our team will confirm your call here shortly.",
      score: 30,
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you to our team now. They'll reply here shortly.",
    },
    thanks: {
      kind: "end",
      text: "Thank you for contacting {{config.businessName}}. Reply anytime if you need anything.",
    },
  },
});

export const leadReplyDefaultConfig = {
  businessName: "our team",
  /** Label of the first welcome button (max 20 characters). */
  docBtn: "Send Price List",
  /** Comma-separated document ids from the Documents library, in send order. */
  documentIds: "",
  /** Optional external link, used only when no library document is chosen. */
  priceListUrl: "",
};

export const FUNNEL_TEMPLATES = { "lead-reply": leadReplyTemplate } as const;
