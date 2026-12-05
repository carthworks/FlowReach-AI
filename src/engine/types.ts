import { z } from "zod";

/**
 * A funnel is data, not code: a set of steps the interpreter walks through.
 * WhatsApp limits: up to 3 reply buttons, each title at most 20 characters.
 */
export const ButtonSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(20),
});

export const FollowUpSchema = z.object({
  afterMinutes: z.number().int().positive(),
  /** Free-form nudge, used while the 24-hour window is still open. */
  text: z.string().optional(),
  /** Approved template, used once the window has closed. */
  template: z
    .object({
      name: z.string(),
      language: z.string().default("en"),
      category: z.enum(["utility", "marketing"]).default("utility"),
      params: z.array(z.string()).default([]),
    })
    .optional(),
});

export const StepSchema = z.object({
  kind: z.enum(["send", "ask", "handover", "end"]),
  /** Supports {{name}}, {{fields.key}} and {{config.key}} placeholders (also in button titles). */
  text: z.string().optional(),
  buttons: z.array(ButtonSchema).max(3).optional(),
  document: z.object({ url: z.string(), filename: z.string() }).optional(),
  /** Send the client's chosen library documents (RenderContext.documents); falls back to `document`. */
  sendDocuments: z.boolean().optional(),
  /** For "ask" without buttons: where to store the reply. */
  saveAs: z.string().optional(),
  /** Next step after a send, or after an ask reply. */
  next: z.string().optional(),
  /** For steps with buttons: button id → next step. */
  routes: z.record(z.string()).optional(),
  /** Points added to the lead score when this step is entered. */
  score: z.number().int().optional(),
  /** Alert the team (sales rep) when this step is entered. */
  notifyTeam: z.boolean().optional(),
  followUp: FollowUpSchema.optional(),
});

export const FunnelDefinitionSchema = z
  .object({
    key: z.string(),
    name: z.string(),
    start: z.string(),
    steps: z.record(StepSchema),
    /** Words that hand the chat to a person at any point. */
    handoverKeywords: z.array(z.string()).default(["agent", "human", "talk to someone", "call me"]),
    handoverStep: z.string().optional(),
    /** Reply when a button step gets an unmatched answer. */
    fallbackText: z.string().default("Please tap one of the options below."),
  })
  .superRefine((def, ctx) => {
    const ids = new Set(Object.keys(def.steps));
    const check = (target: string | undefined, path: string) => {
      if (target && !ids.has(target)) {
        ctx.addIssue({ code: "custom", message: `Unknown step "${target}" at ${path}` });
      }
    };
    check(def.start, "start");
    check(def.handoverStep, "handoverStep");
    for (const [id, step] of Object.entries(def.steps)) {
      check(step.next, `${id}.next`);
      for (const [btn, target] of Object.entries(step.routes ?? {})) check(target, `${id}.routes.${btn}`);
      if (step.buttons && step.kind !== "ask") {
        ctx.addIssue({ code: "custom", message: `Step "${id}" has buttons but is not an "ask" step` });
      }
    }
  });

export type Button = z.infer<typeof ButtonSchema>;
export type Step = z.infer<typeof StepSchema>;
export type FollowUp = z.infer<typeof FollowUpSchema>;
export type FunnelDefinition = z.infer<typeof FunnelDefinitionSchema>;

export interface LeadState {
  stepId: string;
  status: "active" | "handover" | "done" | "opted_out";
  awaiting: boolean;
  fields: Record<string, string>;
  score: number;
}

export interface RenderContext {
  name?: string | null;
  config: Record<string, string>;
  /** Documents picked in Settings, in send order. */
  documents?: { url: string; filename: string; caption?: string }[];
}

export type EngineEvent =
  | { type: "start" }
  | { type: "inbound"; text?: string; buttonId?: string }
  | { type: "timer"; stepId: string };

export type EngineAction =
  | { type: "send_text"; text: string; buttons?: Button[] }
  | { type: "send_document"; url: string; filename: string; caption?: string }
  | { type: "send_followup"; text?: string; template?: FollowUp["template"] }
  | { type: "schedule_timer"; stepId: string; afterMinutes: number }
  | { type: "cancel_timers" }
  | { type: "notify_team"; reason: string }
  | { type: "log"; event: string; detail?: Record<string, unknown> };

export interface EngineResult {
  state: LeadState;
  actions: EngineAction[];
}
