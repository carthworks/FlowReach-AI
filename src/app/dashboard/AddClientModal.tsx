"use client";

import { useActionState, useEffect, useState } from "react";
import { showToast } from "@/components/Toast";
import { createClient, type CreateClientState } from "./actions";

export interface TemplateOption {
  key: string;
  name: string;
  industry: string;
  tagline: string;
  defaultDocBtn: string;
}

const INDUSTRIES = [
  "Services & Local Business",
  "Clinics & Diagnostics",
  "E-commerce & D2C",
  "Real Estate",
  "Education & Coaching",
  "B2B & Manufacturing",
];

const INITIAL: CreateClientState = { error: null };

export default function AddClientModal({ templates }: { templates: TemplateOption[] }) {
  const [open, setOpen] = useState(false);
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [templateKey, setTemplateKey] = useState(templates[0]?.key ?? "lead-reply");
  const [docBtn, setDocBtn] = useState(templates[0]?.defaultDocBtn ?? "Send Price List");
  const [waMode, setWaMode] = useState<"mock" | "live">("mock");
  const [createOwner, setCreateOwner] = useState(false);

  const [state, action, pending] = useActionState(createClient, INITIAL);

  useEffect(() => {
    if (state.error) showToast(state.error, "error");
  }, [state]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function handleIndustryChange(nextIndustry: string) {
    setIndustry(nextIndustry);
    const match = templates.find((t) => t.industry === nextIndustry);
    if (match) {
      setTemplateKey(match.key);
      setDocBtn(match.defaultDocBtn);
    }
  }

  function handleTemplateChange(nextKey: string) {
    setTemplateKey(nextKey);
    const match = templates.find((t) => t.key === nextKey);
    if (match) setDocBtn(match.defaultDocBtn);
  }

  const activeTemplate = templates.find((t) => t.key === templateKey);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-accent">
        + Add Client
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-client-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pending) setOpen(false);
          }}
        >
          <div className="section-smooth max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Client Onboarding</p>
                <h2 id="add-client-title" className="text-lg font-black text-navy">
                  Add New Client Workspace
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={pending}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <form action={action} className="space-y-5 p-6">
              {state.error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
                  {state.error}
                </div>
              )}

              {/* Section 1: Business Details */}
              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-slate-400">1. Business Details</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="modal-name">Client / Business name *</label>
                    <input
                      className="input"
                      id="modal-name"
                      name="name"
                      required
                      minLength={2}
                      placeholder="e.g. City Care Dental Clinic"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="modal-industry">Industry</label>
                    <select
                      className="input"
                      id="modal-industry"
                      name="industry"
                      value={industry}
                      onChange={(e) => handleIndustryChange(e.target.value)}
                    >
                      {INDUSTRIES.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="modal-businessName">Display name in WhatsApp messages</label>
                    <input
                      className="input"
                      id="modal-businessName"
                      name="businessName"
                      placeholder="Defaults to client name"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="modal-displayPhone">Business WhatsApp number (optional)</label>
                    <input
                      className="input"
                      id="modal-displayPhone"
                      name="displayPhone"
                      placeholder="+91 98xxx xxxxx"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Starter Workflow Template */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-black uppercase tracking-wider text-slate-400">2. Starter Workflow Template</p>
                <div>
                  <label className="label" htmlFor="modal-template">Industry funnel pack</label>
                  <select
                    className="input"
                    id="modal-template"
                    name="templateKey"
                    value={templateKey}
                    onChange={(e) => handleTemplateChange(e.target.value)}
                  >
                    {templates.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name} ({t.industry})
                      </option>
                    ))}
                  </select>
                  {activeTemplate && (
                    <p className="mt-1 text-[11px] text-slate-500">{activeTemplate.tagline}</p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label flex justify-between" htmlFor="modal-docBtn">
                      <span>Document button label</span>
                      <span className="text-slate-400">{docBtn.length}/20</span>
                    </label>
                    <input
                      className="input"
                      id="modal-docBtn"
                      name="docBtn"
                      maxLength={20}
                      value={docBtn}
                      onChange={(e) => setDocBtn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="modal-priceListUrl">Price list / brochure PDF link (optional)</label>
                    <input
                      className="input"
                      id="modal-priceListUrl"
                      name="priceListUrl"
                      type="url"
                      placeholder="https://example.com/brochure.pdf"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: WhatsApp Connection Mode */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-black uppercase tracking-wider text-slate-400">3. WhatsApp Connection</p>
                <input type="hidden" name="waMode" value={waMode} />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWaMode("mock")}
                    className={`rounded-xl border p-3 text-left transition ${
                      waMode === "mock"
                        ? "border-brand bg-sky-50 ring-2 ring-brand/15"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <p className="text-xs font-black text-navy">Mock Mode (Test safely)</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Test in Simulator immediately. Connect Meta later.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaMode("live")}
                    className={`rounded-xl border p-3 text-left transition ${
                      waMode === "live"
                        ? "border-brand bg-sky-50 ring-2 ring-brand/15"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <p className="text-xs font-black text-navy">Live Mode (Meta Cloud API)</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Connect official Meta Phone ID &amp; token now.</p>
                  </button>
                </div>

                {waMode === "live" && (
                  <div className="grid gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="modal-phoneNumberId">Meta Phone number ID *</label>
                      <input className="input" id="modal-phoneNumberId" name="phoneNumberId" required placeholder="Numeric ID from Meta" />
                    </div>
                    <div>
                      <label className="label" htmlFor="modal-wabaId">WABA ID</label>
                      <input className="input" id="modal-wabaId" name="wabaId" placeholder="WhatsApp Business Account ID" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor="modal-accessToken">Permanent system-user access token *</label>
                      <input
                        className="input"
                        id="modal-accessToken"
                        name="accessToken"
                        type="password"
                        autoComplete="off"
                        required
                        placeholder="Stored encrypted with AES-256-GCM"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Optional Client Owner Login */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-navy">
                  <input
                    type="checkbox"
                    name="createClientOwner"
                    checked={createOwner}
                    onChange={(e) => setCreateOwner(e.target.checked)}
                  />
                  Also create a portal login account for this client&apos;s owner
                </label>

                {createOwner && (
                  <div className="grid gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-3">
                    <div>
                      <label className="label" htmlFor="modal-ownerName">Owner name *</label>
                      <input className="input" id="modal-ownerName" name="ownerName" required placeholder="e.g. Dr. Karthik" />
                    </div>
                    <div>
                      <label className="label" htmlFor="modal-ownerEmail">Owner email *</label>
                      <input className="input" id="modal-ownerEmail" name="ownerEmail" type="email" required placeholder="owner@clinic.com" />
                    </div>
                    <div>
                      <label className="label" htmlFor="modal-ownerPassword">Temp password *</label>
                      <input className="input" id="modal-ownerPassword" name="ownerPassword" type="password" minLength={8} required placeholder="Min 8 chars" />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">
                  Cancel
                </button>
                <button type="submit" disabled={pending} className="btn-accent">
                  {pending ? "Creating workspace…" : "Create Client Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
