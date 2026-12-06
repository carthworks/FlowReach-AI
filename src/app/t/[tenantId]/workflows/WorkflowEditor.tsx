"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { showToast } from "@/components/Toast";
import type { Button, FunnelDefinition, Step } from "@/engine/types";
import { activateFunnelAction, publishFunnelAction, switchVersionAction, type PublishState } from "./actions";

interface VersionItem {
  id: string;
  version: number;
  createdAt: string;
}

interface Props {
  tenantId: string;
  funnelId: string;
  isActive: boolean;
  liveVersionId: string | null;
  initialDefinition: FunnelDefinition;
  versions: VersionItem[];
}

const KIND_BADGE: Record<Step["kind"], string> = {
  ask: "bg-sky-100 text-sky-800",
  send: "bg-emerald-100 text-emerald-800",
  handover: "bg-amber-100 text-amber-800",
  end: "bg-slate-200 text-slate-700",
};

const PLACEHOLDERS = ["{{name}}", "{{config.businessName}}", "{{fields.preferred_time}}"];

const INITIAL_PUBLISH: PublishState = { ok: false, message: null, errors: [] };

export default function WorkflowEditor({
  tenantId,
  funnelId,
  isActive,
  liveVersionId,
  initialDefinition,
  versions,
}: Props) {
  const [def, setDef] = useState<FunnelDefinition>(initialDefinition);
  const stepIds = useMemo(() => Object.keys(def.steps), [def.steps]);
  const [selectedId, setSelectedId] = useState<string>(initialDefinition.start || stepIds[0] || "");
  const [showJson, setShowJson] = useState(false);
  const [newStepName, setNewStepName] = useState("");
  const [state, publishAction, pending] = useActionState(
    publishFunnelAction.bind(null, tenantId, funnelId),
    INITIAL_PUBLISH,
  );

  useEffect(() => {
    if (state.ok && state.message) showToast(state.message, "success");
    else if (state.errors.length > 0) showToast(state.errors[0], "error");
  }, [state]);

  const selectedStep: Step | undefined = def.steps[selectedId];

  function updateStep(stepId: string, updater: (prev: Step) => Step) {
    setDef((prev) => ({
      ...prev,
      steps: { ...prev.steps, [stepId]: updater(prev.steps[stepId]) },
    }));
  }

  function addStep() {
    const clean = newStepName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_|_$/g, "");
    const id = clean || `step_${stepIds.length + 1}`;
    if (def.steps[id]) {
      setSelectedId(id);
      return;
    }
    setDef((prev) => ({
      ...prev,
      steps: {
        ...prev.steps,
        [id]: { kind: "ask", text: "Hi {{name}}, how can we help?", next: prev.handoverStep ?? undefined },
      },
    }));
    setSelectedId(id);
    setNewStepName("");
  }

  function deleteStep(stepId: string) {
    if (stepId === def.start) return;
    setDef((prev) => {
      const nextSteps = { ...prev.steps };
      delete nextSteps[stepId];
      // Clean dangling references to the deleted step.
      for (const [k, s] of Object.entries(nextSteps)) {
        const cleanedRoutes = s.routes
          ? Object.fromEntries(Object.entries(s.routes).filter(([, target]) => target !== stepId))
          : undefined;
        nextSteps[k] = {
          ...s,
          next: s.next === stepId ? undefined : s.next,
          routes: cleanedRoutes && Object.keys(cleanedRoutes).length ? cleanedRoutes : undefined,
        };
      }
      return {
        ...prev,
        handoverStep: prev.handoverStep === stepId ? undefined : prev.handoverStep,
        steps: nextSteps,
      };
    });
    setSelectedId(def.start);
  }

  function updateButton(index: number, patch: Partial<Button>, targetStep?: string) {
    if (!selectedStep) return;
    updateStep(selectedId, (prev) => {
      const buttons = [...(prev.buttons ?? [])];
      const oldBtn = buttons[index];
      if (!oldBtn) return prev;
      const nextBtn = { ...oldBtn, ...patch };
      buttons[index] = nextBtn;
      const routes = { ...(prev.routes ?? {}) };
      if (patch.id && patch.id !== oldBtn.id) {
        routes[patch.id] = routes[oldBtn.id] ?? def.start;
        delete routes[oldBtn.id];
      }
      if (targetStep !== undefined) {
        routes[nextBtn.id] = targetStep;
      }
      return { ...prev, buttons, routes };
    });
  }

  function addButton() {
    if (!selectedStep || (selectedStep.buttons?.length ?? 0) >= 3) return;
    const idx = (selectedStep.buttons?.length ?? 0) + 1;
    const id = `opt_${idx}`;
    const defaultTarget = stepIds.find((s) => s !== selectedId) ?? def.start;
    updateStep(selectedId, (prev) => ({
      ...prev,
      buttons: [...(prev.buttons ?? []), { id, title: `Option ${idx}` }],
      routes: { ...(prev.routes ?? {}), [id]: defaultTarget },
      next: undefined,
      saveAs: undefined,
    }));
  }

  function removeButton(index: number) {
    if (!selectedStep) return;
    updateStep(selectedId, (prev) => {
      const buttons = [...(prev.buttons ?? [])];
      const [removed] = buttons.splice(index, 1);
      const routes = { ...(prev.routes ?? {}) };
      if (removed) delete routes[removed.id];
      return {
        ...prev,
        buttons: buttons.length ? buttons : undefined,
        routes: Object.keys(routes).length ? routes : undefined,
      };
    });
  }

  const liveVersion = versions.find((v) => v.id === liveVersionId) ?? versions[0];

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-black text-navy">{def.name}</h1>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              v{liveVersion?.version ?? 1}
            </span>
            {isActive ? (
              <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
                Active for new leads
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500">
                Inactive
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Publishing creates a new immutable version — leads already in progress finish on their version safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isActive && (
            <form action={activateFunnelAction.bind(null, tenantId, funnelId)}>
              <button className="btn-ghost">Set Active</button>
            </form>
          )}
          <Link href={`/t/${tenantId}/simulator`} className="btn-ghost">
            Test in Simulator
          </Link>
          <button type="button" onClick={() => setShowJson((v) => !v)} className="btn-ghost">
            {showJson ? "Visual Editor" : "View JSON"}
          </button>
          <form action={publishAction}>
            <input type="hidden" name="definitionJson" value={JSON.stringify(def)} />
            <button className="btn-accent" disabled={pending}>
              {pending ? "Publishing…" : "Publish New Version"}
            </button>
          </form>
        </div>
      </div>

      {/* Feedback Banner */}
      {state.message && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-xs font-semibold text-green-900">
          {state.message}
        </div>
      )}
      {state.errors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          <p className="font-bold">Could not publish workflow:</p>
          <ul className="mt-1 list-disc pl-4">
            {state.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {showJson ? (
        <div className="card space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">FunnelDefinition JSON (read-only preview)</p>
          <pre className="max-h-[540px] overflow-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
            {JSON.stringify(def, null, 2)}
          </pre>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)] xl:items-start">
          {/* Left: Step Flow List */}
          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Steps ({stepIds.length})
              </h2>
            </div>

            <div className="space-y-2">
              {stepIds.map((id) => {
                const s = def.steps[id];
                const isSelected = id === selectedId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedId(id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-brand bg-sky-50/60 ring-2 ring-brand/15"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono text-xs font-bold text-navy">{id}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${KIND_BADGE[s.kind]}`}>
                        {s.kind}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {def.start === id && (
                        <span className="rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-white">START</span>
                      )}
                      {def.handoverStep === id && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">HANDOVER</span>
                      )}
                      {s.score ? (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          +{s.score} pts
                        </span>
                      ) : null}
                      {s.followUp ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          ⏱ {s.followUp.afterMinutes}m
                        </span>
                      ) : null}
                      {s.notifyTeam && (
                        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800">
                          Team alert
                        </span>
                      )}
                    </div>
                    {s.text && <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-500">{s.text}</p>}
                    {s.buttons && s.buttons.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {s.buttons.map((b) => (
                          <span key={b.id} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {b.title} → {s.routes?.[b.id] ?? "?"}
                          </span>
                        ))}
                      </div>
                    )}
                    {!s.buttons?.length && s.next && (
                      <p className="mt-1.5 text-[10px] font-semibold text-slate-500">→ {s.next}</p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-slate-200 pt-3">
              <label className="label" htmlFor="newStepName">Add a new step</label>
              <div className="flex gap-2">
                <input
                  id="newStepName"
                  className="input text-xs"
                  placeholder="e.g. ask_budget"
                  value={newStepName}
                  onChange={(e) => setNewStepName(e.target.value)}
                />
                <button type="button" onClick={addStep} className="btn-primary shrink-0 px-3 text-xs">
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Right: Selected Step Inspector + Workflow Settings */}
          <div className="space-y-5">
            {selectedStep && (
              <div className="card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Editing step</p>
                    <h2 className="font-mono text-base font-black text-navy">{selectedId}</h2>
                  </div>
                  {selectedId !== def.start && (
                    <button
                      type="button"
                      onClick={() => deleteStep(selectedId)}
                      className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Delete step
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="label">Step kind</label>
                    <select
                      className="input"
                      value={selectedStep.kind}
                      onChange={(e) => {
                        const kind = e.target.value as Step["kind"];
                        updateStep(selectedId, (prev) => ({
                          ...prev,
                          kind,
                          buttons: kind === "ask" ? prev.buttons : undefined,
                          routes: kind === "ask" ? prev.routes : undefined,
                        }));
                      }}
                    >
                      <option value="ask">Ask (wait for reply)</option>
                      <option value="send">Send (auto-continue)</option>
                      <option value="handover">Handover to team</option>
                      <option value="end">End funnel</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Lead score (+points)</label>
                    <input
                      type="number"
                      className="input"
                      value={selectedStep.score ?? ""}
                      placeholder="0"
                      onChange={(e) =>
                        updateStep(selectedId, (prev) => ({
                          ...prev,
                          score: e.target.value === "" ? undefined : Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedStep.notifyTeam)}
                        onChange={(e) =>
                          updateStep(selectedId, (prev) => ({ ...prev, notifyTeam: e.target.checked || undefined }))
                        }
                      />
                      Alert team when reached
                    </label>
                  </div>
                </div>

                {/* Message Text */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="label mb-0">WhatsApp message text</label>
                    <div className="flex flex-wrap gap-1">
                      {PLACEHOLDERS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            updateStep(selectedId, (prev) => ({ ...prev, text: `${prev.text ?? ""}${p}` }))
                          }
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 hover:bg-slate-200"
                        >
                          +{p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    className="input mt-1.5 font-sans"
                    value={selectedStep.text ?? ""}
                    onChange={(e) => updateStep(selectedId, (prev) => ({ ...prev, text: e.target.value }))}
                  />
                </div>

                {/* Send documents toggle */}
                {selectedStep.kind === "send" && (
                  <label className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedStep.sendDocuments)}
                      onChange={(e) =>
                        updateStep(selectedId, (prev) => ({ ...prev, sendDocuments: e.target.checked || undefined }))
                      }
                    />
                    Attach client&apos;s selected Documents library PDFs (configured in Settings)
                  </label>
                )}

                {/* Ask step: Reply Buttons OR Free-text SaveAs */}
                {selectedStep.kind === "ask" && (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-black text-navy">Interactive Reply Buttons (max 3)</p>
                        <p className="text-[11px] text-slate-500">WhatsApp limits button labels to 20 characters.</p>
                      </div>
                      {(selectedStep.buttons?.length ?? 0) < 3 && (
                        <button type="button" onClick={addButton} className="btn-ghost px-2.5 py-1 text-xs">
                          + Add button
                        </button>
                      )}
                    </div>

                    {selectedStep.buttons && selectedStep.buttons.length > 0 ? (
                      <div className="space-y-2">
                        {selectedStep.buttons.map((b, i) => {
                          const tooLong = b.title.length > 20;
                          return (
                            <div key={i} className="grid gap-2 rounded-lg bg-slate-50 p-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                              <div>
                                <label className="label flex justify-between">
                                  <span>Button label</span>
                                  <span className={tooLong ? "text-red-600" : "text-slate-400"}>{b.title.length}/20</span>
                                </label>
                                <input
                                  className="input text-xs"
                                  value={b.title}
                                  maxLength={20}
                                  onChange={(e) => updateButton(i, { title: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="label">Go to step</label>
                                <select
                                  className="input text-xs"
                                  value={selectedStep.routes?.[b.id] ?? ""}
                                  onChange={(e) => updateButton(i, {}, e.target.value)}
                                >
                                  {stepIds.map((target) => (
                                    <option key={target} value={target}>
                                      {target}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeButton(i)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-500 hover:text-red-600"
                                title="Remove button"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="label">Save customer&apos;s reply as field</label>
                          <input
                            className="input text-xs font-mono"
                            placeholder="e.g. preferred_time"
                            value={selectedStep.saveAs ?? ""}
                            onChange={(e) =>
                              updateStep(selectedId, (prev) => ({ ...prev, saveAs: e.target.value.trim() || undefined }))
                            }
                          />
                        </div>
                        <div>
                          <label className="label">Next step after reply</label>
                          <select
                            className="input text-xs"
                            value={selectedStep.next ?? ""}
                            onChange={(e) =>
                              updateStep(selectedId, (prev) => ({ ...prev, next: e.target.value || undefined }))
                            }
                          >
                            <option value="">(Finish funnel)</option>
                            {stepIds.map((target) => (
                              <option key={target} value={target}>
                                {target}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Send step: Next step */}
                {selectedStep.kind === "send" && (
                  <div>
                    <label className="label">Next step</label>
                    <select
                      className="input text-xs"
                      value={selectedStep.next ?? ""}
                      onChange={(e) =>
                        updateStep(selectedId, (prev) => ({ ...prev, next: e.target.value || undefined }))
                      }
                    >
                      <option value="">(Finish funnel)</option>
                      {stepIds.map((target) => (
                        <option key={target} value={target}>
                          {target}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Follow-up timer for Ask steps */}
                {selectedStep.kind === "ask" && (
                  <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                    <label className="flex items-center gap-2 text-xs font-bold text-navy">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedStep.followUp)}
                        onChange={(e) =>
                          updateStep(selectedId, (prev) => ({
                            ...prev,
                            followUp: e.target.checked
                              ? { afterMinutes: 60, text: "Hi {{name}}, just checking in!" }
                              : undefined,
                          }))
                        }
                      />
                      Send a follow-up nudge if lead doesn&apos;t reply
                    </label>
                    {selectedStep.followUp && (
                      <div className="grid gap-3 pt-2 sm:grid-cols-[140px_1fr]">
                        <div>
                          <label className="label">After (minutes)</label>
                          <input
                            type="number"
                            min={1}
                            className="input text-xs"
                            value={selectedStep.followUp.afterMinutes}
                            onChange={(e) =>
                              updateStep(selectedId, (prev) => ({
                                ...prev,
                                followUp: prev.followUp
                                  ? { ...prev.followUp, afterMinutes: Math.max(1, Number(e.target.value) || 60) }
                                  : undefined,
                              }))
                            }
                          />
                        </div>
                        <div>
                          <label className="label">Follow-up message (inside 24h window)</label>
                          <input
                            className="input text-xs"
                            value={selectedStep.followUp.text ?? ""}
                            onChange={(e) =>
                              updateStep(selectedId, (prev) => ({
                                ...prev,
                                followUp: prev.followUp ? { ...prev.followUp, text: e.target.value } : undefined,
                              }))
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Global Workflow Settings */}
            <div className="card space-y-4">
              <h2 className="text-sm font-black text-navy">Workflow Settings</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">Workflow name</label>
                  <input
                    className="input text-xs"
                    value={def.name}
                    onChange={(e) => setDef((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label">Start step</label>
                  <select
                    className="input text-xs"
                    value={def.start}
                    onChange={(e) => setDef((prev) => ({ ...prev, start: e.target.value }))}
                  >
                    {stepIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Handover step</label>
                  <select
                    className="input text-xs"
                    value={def.handoverStep ?? ""}
                    onChange={(e) => setDef((prev) => ({ ...prev, handoverStep: e.target.value || undefined }))}
                  >
                    <option value="">(None)</option>
                    {stepIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Handover keywords (comma-separated)</label>
                  <input
                    className="input text-xs"
                    value={def.handoverKeywords.join(", ")}
                    onChange={(e) =>
                      setDef((prev) => ({
                        ...prev,
                        handoverKeywords: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="label">Unmatched button fallback text</label>
                  <input
                    className="input text-xs"
                    value={def.fallbackText}
                    onChange={(e) => setDef((prev) => ({ ...prev, fallbackText: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            {/* Version History */}
            <div className="card space-y-3">
              <h2 className="text-sm font-black text-navy">Version History (Immutable)</h2>
              <div className="flex flex-wrap gap-2">
                {versions.map((v) => {
                  const isLive = v.id === liveVersion?.id;
                  return (
                    <div
                      key={v.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                        isLive ? "border-brand bg-sky-50 text-navy" : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      <span className="font-bold">v{v.version}</span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(v.createdAt).toLocaleDateString()}
                      </span>
                      {isLive ? (
                        <span className="rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">Live</span>
                      ) : (
                        <form action={switchVersionAction.bind(null, tenantId, funnelId, v.id)}>
                          <button className="font-semibold text-brand hover:underline">Restore</button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
