import { describe, expect, it } from "vitest";
import { initialState, render, runFunnel } from "@/engine/interpreter";
import { FunnelDefinitionSchema } from "@/engine/types";
import { leadReplyTemplate as def } from "@/engine/templates/lead-reply";

const ctx = { name: "Ramesh", config: { businessName: "Acme", priceListUrl: "https://x.test/p.pdf" } };

function start() {
  return runFunnel(def, initialState(def), { type: "start" }, ctx);
}

describe("funnel engine — Lead Reply", () => {
  it("starts with a welcome message carrying 3 buttons and schedules a follow-up", () => {
    const r = start();
    const send = r.actions.find((a) => a.type === "send_text");
    expect(send && send.type === "send_text" && send.text).toContain("Hi Ramesh");
    expect(send && send.type === "send_text" && send.buttons?.length).toBe(3);
    expect(r.actions).toContainEqual({ type: "schedule_timer", stepId: "welcome", afterMinutes: 60 });
    expect(r.state).toMatchObject({ stepId: "welcome", awaiting: true, status: "active", score: 10 });
  });

  it("price button sends the document, then asks the next question", () => {
    const r = runFunnel(def, start().state, { type: "inbound", buttonId: "price" }, ctx);
    expect(r.actions).toContainEqual(expect.objectContaining({ type: "send_document", url: "https://x.test/p.pdf" }));
    expect(r.actions[0]).toEqual({ type: "cancel_timers" });
    expect(r.state).toMatchObject({ stepId: "after_price", awaiting: true, score: 20 });
  });

  it("matches a typed button title as well as a button id", () => {
    const r = runFunnel(def, start().state, { type: "inbound", text: "  book a CALL " }, ctx);
    expect(r.state.stepId).toBe("ask_time");
  });

  it("re-prompts with the same buttons on an unmatched reply", () => {
    const s = start().state;
    const r = runFunnel(def, s, { type: "inbound", text: "hmm" }, ctx);
    expect(r.state).toEqual(s);
    expect(r.actions[0]).toMatchObject({ type: "send_text", text: def.fallbackText });
  });

  it("saves a free-text answer, alerts the team and finishes", () => {
    const s1 = runFunnel(def, start().state, { type: "inbound", buttonId: "call" }, ctx).state;
    const r = runFunnel(def, s1, { type: "inbound", text: "Tomorrow 11 AM" }, ctx);
    expect(r.state.fields.preferred_time).toBe("Tomorrow 11 AM");
    expect(r.actions).toContainEqual(expect.objectContaining({ type: "notify_team" }));
    expect(r.state.status).toBe("done");
    expect(r.state.score).toBe(40);
  });

  it("hands over when the contact asks for a person, and then stays silent", () => {
    const r = runFunnel(def, start().state, { type: "inbound", text: "can I talk to a human?" }, ctx);
    expect(r.state.status).toBe("handover");
    expect(r.actions).toContainEqual(expect.objectContaining({ type: "notify_team" }));
    const r2 = runFunnel(def, r.state, { type: "inbound", text: "hello?" }, ctx);
    expect(r2.actions).toEqual([]);
  });

  it("follow-up timer fires only if the lead is still waiting on that step", () => {
    const s = start().state;
    const fire = runFunnel(def, s, { type: "timer", stepId: "welcome" }, ctx);
    expect(fire.actions[0]).toMatchObject({ type: "send_followup" });
    const moved = runFunnel(def, s, { type: "inbound", buttonId: "call" }, ctx).state;
    expect(runFunnel(def, moved, { type: "timer", stepId: "welcome" }, ctx).actions).toEqual([]);
  });

  it("does nothing at all for an opted-out lead", () => {
    const s = { ...start().state, status: "opted_out" as const };
    expect(runFunnel(def, s, { type: "inbound", text: "hi" }, ctx).actions).toEqual([]);
    expect(runFunnel(def, s, { type: "timer", stepId: "welcome" }, ctx).actions).toEqual([]);
  });

  it("restarts the funnel when a finished lead writes again", () => {
    const done = { ...start().state, status: "done" as const, awaiting: false };
    const r = runFunnel(def, done, { type: "inbound", text: "hi again" }, ctx);
    expect(r.state).toMatchObject({ status: "active", stepId: "welcome", awaiting: true });
  });

  it("is deterministic: same input gives the same output", () => {
    const s = start().state;
    const a = runFunnel(def, s, { type: "inbound", buttonId: "price" }, ctx);
    const b = runFunnel(def, s, { type: "inbound", buttonId: "price" }, ctx);
    expect(a).toEqual(b);
  });
});

describe("funnel definitions", () => {
  it("rejects a route to an unknown step", () => {
    const bad = { ...def, steps: { ...def.steps, welcome: { ...def.steps.welcome, routes: { price: "nowhere" } } } };
    expect(() => FunnelDefinitionSchema.parse(bad)).toThrow(/Unknown step.*nowhere/);
  });

  it("rejects button titles longer than WhatsApp's 20 characters", () => {
    const bad = {
      ...def,
      steps: { ...def.steps, welcome: { ...def.steps.welcome, buttons: [{ id: "x", title: "This title is far too long" }] } },
    };
    expect(() => FunnelDefinitionSchema.parse(bad)).toThrow();
  });

  it("stops a send loop instead of running forever", () => {
    const loop = FunnelDefinitionSchema.parse({
      key: "loop",
      name: "Loop",
      start: "a",
      steps: { a: { kind: "send", text: "a", next: "b" }, b: { kind: "send", text: "b", next: "a" } },
    });
    const r = runFunnel(loop, initialState(loop), { type: "start" }, ctx);
    expect(r.state.status).toBe("handover");
  });

  it("renders placeholders and falls back for a missing name", () => {
    const s = { ...initialState(def), fields: { city: "Chennai" } };
    expect(render("Hi {{name}} from {{fields.city}} at {{config.businessName}}", s, { name: "", config: { businessName: "Acme" } }))
      .toBe("Hi there from Chennai at Acme");
  });
});
