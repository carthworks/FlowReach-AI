import type {
  EngineAction,
  EngineEvent,
  EngineResult,
  FunnelDefinition,
  LeadState,
  RenderContext,
  Step,
} from "./types";

/** Guards against definitions that loop through send steps forever. */
const MAX_CHAIN = 12;

export function initialState(def: FunnelDefinition): LeadState {
  return { stepId: def.start, status: "active", awaiting: false, fields: {}, score: 0 };
}

/** Replaces {{name}}, {{fields.x}} and {{config.x}}; unknown keys become empty. */
export function render(text: string, state: LeadState, ctx: RenderContext): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    if (key === "name") return ctx.name?.trim() || "there";
    if (key.startsWith("fields.")) return state.fields[key.slice(7)] ?? "";
    if (key.startsWith("config.")) return ctx.config[key.slice(7)] ?? "";
    return state.fields[key] ?? "";
  });
}

/** Button titles may use placeholders; WhatsApp allows at most 20 characters. */
function renderButtons(buttons: Step["buttons"], state: LeadState, ctx: RenderContext) {
  return buttons?.map((b) => ({ id: b.id, title: (render(b.title, state, ctx).trim() || b.id).slice(0, 20) }));
}

function normalise(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function wantsHuman(def: FunnelDefinition, text?: string): boolean {
  if (!text) return false;
  const t = normalise(text);
  return def.handoverKeywords.some((k) => t === normalise(k) || t.includes(normalise(k)));
}

/**
 * Pure, deterministic step function: same definition + state + event → same result.
 * It never talks to WhatsApp or the database; callers execute the returned actions.
 */
export function runFunnel(
  def: FunnelDefinition,
  current: LeadState,
  event: EngineEvent,
  ctx: RenderContext,
): EngineResult {
  const state: LeadState = { ...current, fields: { ...current.fields } };
  const actions: EngineAction[] = [];

  if (state.status === "opted_out") return { state, actions };

  if (event.type === "start") {
    enterStep(def, def.start, state, ctx, actions, 0);
    return { state, actions };
  }

  if (event.type === "timer") {
    const step = def.steps[event.stepId];
    // Only nudge if the lead is still waiting on that same step.
    if (state.status === "active" && state.awaiting && state.stepId === event.stepId && step?.followUp) {
      const f = step.followUp;
      actions.push({
        type: "send_followup",
        text: f.text ? render(f.text, state, ctx) : undefined,
        template: f.template,
      });
      actions.push({ type: "log", event: "follow_up", detail: { stepId: event.stepId } });
    }
    return { state, actions };
  }

  // Inbound message.
  if (state.status === "handover") return { state, actions }; // a person is handling the chat

  if (state.status === "done") {
    // A returning contact starts the funnel again.
    state.status = "active";
    state.awaiting = false;
    enterStep(def, def.start, state, ctx, actions, 0);
    return { state, actions };
  }

  if (wantsHuman(def, event.text) && !event.buttonId) {
    actions.push({ type: "cancel_timers" });
    if (def.handoverStep) enterStep(def, def.handoverStep, state, ctx, actions, 0);
    else handover(state, actions, "Contact asked for a person");
    return { state, actions };
  }

  const step = def.steps[state.stepId];
  if (!step || !state.awaiting) {
    // Not waiting on anything: restart from the top.
    enterStep(def, def.start, state, ctx, actions, 0);
    return { state, actions };
  }

  if (step.buttons?.length) {
    const shown = renderButtons(step.buttons, state, ctx) ?? [];
    const match =
      shown.find((b) => b.id === event.buttonId) ?? shown.find((b) => event.text && normalise(b.title) === normalise(event.text));
    const target = match ? step.routes?.[match.id] : undefined;
    if (!match || !target) {
      actions.push({
        type: "send_text",
        text: render(def.fallbackText, state, ctx),
        buttons: renderButtons(step.buttons, state, ctx),
      });
      actions.push({ type: "log", event: "unmatched_reply", detail: { stepId: state.stepId, text: event.text } });
      return { state, actions };
    }
    actions.push({ type: "cancel_timers" });
    actions.push({ type: "log", event: "button", detail: { stepId: state.stepId, buttonId: match.id } });
    state.awaiting = false;
    enterStep(def, target, state, ctx, actions, 0);
    return { state, actions };
  }

  // Free-text answer to a question.
  if (step.saveAs && event.text) state.fields[step.saveAs] = event.text.trim().slice(0, 500);
  actions.push({ type: "cancel_timers" });
  actions.push({ type: "log", event: "answer", detail: { stepId: state.stepId, field: step.saveAs } });
  state.awaiting = false;
  if (step.next) enterStep(def, step.next, state, ctx, actions, 0);
  else finish(state, actions);
  return { state, actions };
}

function enterStep(
  def: FunnelDefinition,
  stepId: string,
  state: LeadState,
  ctx: RenderContext,
  actions: EngineAction[],
  depth: number,
): void {
  if (depth > MAX_CHAIN) {
    handover(state, actions, "Funnel loop detected");
    return;
  }
  const step: Step | undefined = def.steps[stepId];
  if (!step) {
    handover(state, actions, `Missing step ${stepId}`);
    return;
  }
  state.stepId = stepId;
  state.awaiting = false;
  if (step.score) state.score += step.score;
  actions.push({ type: "log", event: "enter_step", detail: { stepId } });

  const library = step.sendDocuments ? (ctx.documents ?? []) : [];
  const fallbackUrl = step.document ? render(step.document.url, state, ctx).trim() : "";
  if (library.length > 0) {
    // The step text introduces the documents; each document carries its own title.
    if (step.text) actions.push({ type: "send_text", text: render(step.text, state, ctx) });
    for (const d of library) actions.push({ type: "send_document", url: d.url, filename: d.filename, caption: d.caption });
  } else if (step.document && fallbackUrl) {
    actions.push({
      type: "send_document",
      url: fallbackUrl,
      filename: step.document.filename,
      caption: step.text ? render(step.text, state, ctx) : undefined,
    });
  } else if (step.sendDocuments) {
    // Nothing uploaded or linked yet: be honest with the customer and tell the team.
    actions.push({ type: "send_text", text: "Thanks! Our team will share the details with you here shortly." });
    actions.push({ type: "notify_team", reason: "Customer asked for documents, but none are set up in Settings" });
  } else if (step.text) {
    actions.push({ type: "send_text", text: render(step.text, state, ctx), buttons: renderButtons(step.buttons, state, ctx) });
  }
  if (step.notifyTeam) actions.push({ type: "notify_team", reason: `Lead reached "${stepId}"` });

  switch (step.kind) {
    case "send":
      if (step.next) enterStep(def, step.next, state, ctx, actions, depth + 1);
      else finish(state, actions);
      return;
    case "ask":
      state.awaiting = true;
      if (step.followUp) {
        actions.push({ type: "schedule_timer", stepId, afterMinutes: step.followUp.afterMinutes });
      }
      return;
    case "handover":
      handover(state, actions, `Funnel step "${stepId}"`);
      return;
    case "end":
      finish(state, actions);
      return;
  }
}

function handover(state: LeadState, actions: EngineAction[], reason: string): void {
  state.status = "handover";
  state.awaiting = false;
  actions.push({ type: "cancel_timers" });
  actions.push({ type: "notify_team", reason });
}

function finish(state: LeadState, actions: EngineAction[]): void {
  state.status = "done";
  state.awaiting = false;
  actions.push({ type: "log", event: "funnel_done" });
}
