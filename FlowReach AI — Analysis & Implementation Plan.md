# FlowReach AI — Analysis & Implementation Plan

Dec 5, 2026 · @Sathish Gunasekaran

## Verdict

Build it, but as a narrow MVP. Ship one vertical first (real estate and builders, where Min Murasu already sells), with three funnel templates, in about 12 weeks. The brief describes the full SaaS at 5–10x that size.

The folder `flowreach-ai` holds one file, `whatsap-automation.txt` (14 KB). It is a product brief written as a prompt. There is no code, PRD, schema or design yet, so this plan starts from zero.

The five decisions that matter most:

1. **Funnel engine:** build a custom, data-driven state machine in NestJS + BullMQ. Do not use n8n as the core engine. Keep n8n only as an optional outbound integration hook.
2. **WhatsApp access:** start as a direct Cloud API app, then register as a Meta Tech Provider with Embedded Signup. Each client owns its WABA and pays Meta directly. Min Murasu bills only its platform fee.
3. **AI scope:** the AI is a sales assistant fenced to one tenant's knowledge base and one funnel. It is never an open-ended chatbot. Meta's API terms ban general-purpose assistants.
4. **Cost model:** price every plan on message volume. Since 1 Oct 2026, Meta also charges for service replies inside the 24-hour window.
5. **MVP cut:** no visual drag-and-drop builder, no external CRM sync and no self-serve billing in v1. Use a form-based stage editor plus templates.

## Analysis of the brief

The brief is strong on product vision but weak on constraints. It lists 7 modules, 17 pre-build deliverables and an MVP of 14 features with no team size, budget, date or success metric.

**What it gets right**

- Configurable funnels, not a fixed bot. That is the real moat against single-purpose WhatsApp tools.
- An AI blueprint that a person approves before anything goes live.
- Tenant isolation, consent, opt-out and audit called out from the start.
- The rule that the AI must not invent prices, features or offers.
- Both agency-managed and self-serve models.

**Gaps and contradictions**

| Issue | Why it matters | Fix in this plan |
| --- | --- | --- |
| The MVP has 14 features, including a visual builder, RAG, CRM and campaigns | That is a full product, not an MVP | Cut to 9 features (MVP scope section) |
| No target customer for v1 | Eight industries means eight template sets and eight knowledge bases | Start with builders and real estate; Min Murasu already sells there |
| "n8n or custom engine" left open | It decides the whole backend | Custom engine (Architecture decisions) |
| No message cost model | Meta charges per delivered message; margins hinge on it | Usage metering in Phase 1 |
| WhatsApp AI policy not mentioned | A general-purpose bot breaks Meta's terms | Scoped assistant with hard guardrails |
| Payments and appointment booking named, no provider | Each one is a separate integration | Calendar link and Razorpay payment link only, in Phase 3 |
| HubSpot, Zoho and Salesforce sync | Three integrations with OAuth and field mapping | Webhook plus CSV export in v1; Zoho first later |
| Indian data law absent | Client leads are personal data under the DPDP Act 2023 | Consent records, retention and deletion in the data model |
| Name not settled | The folder says FlowReach AI; the brief says Min Murasu platform | Open decision |

**Over-scoped for v1:** drag-and-drop canvas builder, multi-CRM sync, self-serve subscription billing, revenue attribution and CAC, eight industry packs, and an AI that builds and tunes funnels by itself.

## Platform facts that shape the design

Four external facts set hard limits on the product. All were checked on 5 Dec 2026.

| Fact | What it means for FlowReach | Source |
| --- | --- | --- |
| Meta's Business API terms ban general-purpose AI chatbots from 15 Jan 2026. AI for support, sales, bookings and lead qualification is still allowed. | The assistant must stay inside one tenant's business and funnel. Off-topic questions get a polite deflection, not an answer. | [TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/), [respond.io](https://respond.io/blog/whatsapp-chatbot-policy-2026) |
| Billing is per delivered message (since 1 Jul 2025). From 1 Oct 2026, service replies and in-window utility messages are charged too, with 1,000 free service messages a month per number. | Every AI reply now costs money. The engine must count messages and plans must cap them. | [Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [non-template pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages/) |
| India list rates: marketing ₹0.8631, utility and authentication ₹0.1150 per message, plus 18% GST. Indian WABAs must bill in INR by 31 Dec 2026. | A 10,000-lead marketing blast costs about ₹10,200 in Meta fees alone. Create client WABAs in INR from day one. | [ChatMaxima rate summary](https://chatmaxima.com/whatsapp-api-pricing/india/), [Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md) |
| A Tech Provider onboards clients through Embedded Signup. The client owns its WABA, pays Meta directly, and the provider bills for its own service. | No reselling of Meta fees, no wallet to manage. Needs Meta app review with advanced access for two WhatsApp permissions. | [Meta partner docs](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/overview/), [Tech Provider onboarding](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider) |

Other rules the engine must enforce: free-form replies only inside the 24-hour customer service window; outside it, only approved templates; opt-in before any marketing template; opt-out honoured at once.

**1Confirmed, the reference.** Its site (fetched 5 Dec 2026) shows a messaging tool, not a funnel platform:

- Template messaging, broadcasts, reminders and a shared inbox, plus SMS and OTP.
- Lead capture from Meta lead ads and click-to-WhatsApp ads; Shopify cart recovery.
- AI assistants for recurring questions on a $250 per month, per number Premium plan; credits at $0.01, a marketing message at 10 credits.
- No funnel builder or CRM is described.

That gap is FlowReach's position: funnels with stages, scoring and a pipeline, set up by an agency for Indian SMBs, priced in rupees.

## Architecture decisions

**1. Custom funnel engine, not n8n.** A funnel is stored as versioned JSON (stages, steps, rules) and run by one interpreter. n8n loses on three counts:

- Its workflows are per-instance graphs with no tenant scope; isolating hundreds of client funnels in it is hard.
- Its Sustainable Use License limits offering it as a hosted service to your customers without a commercial agreement.
- Per-lead state (which stage, which question, the 24-hour window) belongs in Postgres next to the CRM, not inside an external tool.

Keep n8n as an optional outbound target: a tenant can point a webhook at its own n8n.

**2. Direct Cloud API, then Tech Provider.** Phase 1 runs on Min Murasu's own test WABA. Before the first paying client, apply as a Tech Provider and add Embedded Signup. A BSP such as Gupshup or Interakt is the fallback only if Meta app review stalls for more than 6 weeks.

**3. Guardrailed AI, model-agnostic.** One `LlmProvider` interface with Claude and OpenAI adapters. Every AI turn:

1. Classifies intent against the current stage's allowed intents.
2. Retrieves only from that tenant's knowledge base (pgvector, HNSW).
3. Returns structured JSON (reply, extracted fields, next action, confidence), validated by schema.
4. Passes a fact check: any price, date or offer in the reply must match a stored fact, else the reply is blocked and the lead goes to a human.

**4. Determinism over prompting.** Stage moves, scores and follow-up timers come from rules in config tables. The LLM only extracts answers and writes wording. That keeps funnels testable and auditable.

**5. Stack.** Use the stack already used on CyberSigma and Sensighty, so nothing new to learn:

| Layer | Choice |
| --- | --- |
| Web | Next.js 15 App Router, TypeScript, shadcn/ui, TanStack Query, Tailwind |
| API and workers | NestJS, BullMQ on Redis |
| Data | PostgreSQL 16 + pgvector, Prisma, row-level security per tenant |
| Auth | Auth.js v5 with org and role claims |
| Files | MinIO (S3 API) for knowledge-base uploads and media |
| Deploy | Docker Compose V2 on one VM for MVP (Mumbai region); Vercel for the web app is optional |

## Core data model

Every business table carries `tenant_id` and a Postgres row-level-security policy keyed on the session's tenant. About 16 tables cover the MVP.

| Table | Holds | Key fields |
| --- | --- | --- |
| `tenant` | One client business | name, industry, plan\_id, status, brand\_voice, locale |
| `user`, `membership` | People and their role per tenant | role: agency\_admin, tenant\_admin, agent, viewer |
| `wa_account` | Client WABA and number | waba\_id, phone\_number\_id, token (encrypted), quality\_rating, messaging\_limit |
| `wa_template` | Approved templates | name, category, language, status, components JSON |
| `contact` | A WhatsApp user per tenant | wa\_id, name, consent\_status, consent\_at, opted\_out\_at, source |
| `consent_event` | Append-only opt-in and opt-out log | contact\_id, kind, channel, evidence |
| `funnel`, `funnel_version` | Funnel and its immutable published versions | definition JSON, status: draft, approved, live |
| `lead` | A contact inside one funnel | funnel\_version\_id, stage\_key, score, status, owner\_user\_id, window\_expires\_at |
| `lead_event` | Every stage move, answer and score change | type, payload, actor (system, ai, user) |
| `conversation`, `message` | The thread and each message | direction, wa\_message\_id, type, status, pricing\_category, cost\_paise |
| `task` | Follow-ups for sales reps | lead\_id, due\_at, assignee, done\_at |
| `scheduled_job` | Timers for follow-ups and reminders | lead\_id, run\_at, step\_key, idempotency\_key |
| `kb_document`, `kb_chunk` | Tenant knowledge base | source, text, embedding vector(1024) |
| `kb_fact` | Structured facts the AI may quote | key, value, kind: price, offer, hours, address |
| `ai_call` | Every LLM call | model, tokens\_in, tokens\_out, cost, latency, blocked\_reason |
| `audit_log` | Admin and config actions | actor, action, target, before, after |

**Invariants, each enforced by a build-blocking test:**

- `TENANT_ISOLATION`: a query run as tenant A returns zero rows of tenant B, for every table.
- `NO_SEND_WITHOUT_CONSENT`: no marketing template goes to a contact whose consent is not `opted_in`.
- `OPT_OUT_IS_FINAL`: after STOP, only a confirmation is sent; no further marketing or AI message.
- `WINDOW_RESPECTED`: no free-form message when `window_expires_at` is past.
- `AI_QUOTES_ONLY_FACTS`: any price or offer in an AI reply matches a `kb_fact`, or the reply is blocked.
- `PUBLISHED_FUNNEL_IMMUTABLE`: a live `funnel_version` is never edited; changes create a new version.
- `WEBHOOK_IDEMPOTENT`: the same `wa_message_id` processed twice changes nothing.

## MVP scope

The MVP keeps 9 of the brief's 14 features, some in a smaller form. The test for v1: one agency admin can onboard a builder, go live with a site-visit funnel in a day, and show booked visits in a weekly report.

| Feature | v1 (12 weeks) | Later | Not planned |
| --- | --- | --- | --- |
| Agency admin portal | Tenants, users, health view | Billing, support desk |  |
| Client onboarding | Form-based profile + Embedded Signup | Guided onboarding by AI |  |
| Funnel editor | Stage list and step forms on JSON | Drag-and-drop canvas |  |
| Templates | 3: real estate site visit, clinic appointment, coaching admission | 8 industry packs |  |
| AI assistant | Scoped Q&A, field extraction, scoring help, summaries, handover | Objection playbooks, multilingual tuning | General chat |
| AI funnel wizard | Drafts a funnel from a description; admin approves | Optimisation suggestions | Auto-deploy without approval |
| Knowledge base | PDF, URL and FAQ upload; fact table | Sync from website or Drive |  |
| CRM | Leads, pipeline board, tasks, owner, notes | HubSpot and Zoho sync | Salesforce in year one |
| Inbox and handover | Shared inbox, take over, hand back to AI | Assignment rules, SLAs |  |
| Follow-ups | Timed reminders per stage, quiet hours, frequency cap | Broadcast campaigns, A/B tests |  |
| Lead sources | Click-to-WhatsApp ads, QR, website widget, CSV import | Meta lead-ads sync | Bought lists |
| Analytics | Funnel conversion by stage, source, response time, message cost | Revenue attribution, CAC |  |
| Booking and payments | Calendar link, Razorpay payment link | Native booking, in-chat pay |  |
| Billing | Manual invoices; usage metered | Plans, self-serve checkout |  |
| Languages | English, Tamil | Hindi and more |  |

## Build plan

Five phases over 12 weeks, plus a 2-week pre-phase for paperwork that runs in parallel. Each phase ends at a gate; the next one does not start until its "done when" holds. The estimate assumes one full-time developer working with Claude Code or Codex, and Sathish on product and sales.

**Phase 0, weeks 0–2 (parallel): accounts and paperwork**

- Meta Business verification for Min Murasu; developer app; test WABA in INR.
- Start the Tech Provider application and app review for `whatsapp_business_messaging` and `whatsapp_business_management`.
- Privacy policy, terms and a DPDP-style data processing agreement for clients.
- Pick the pilot client: one builder or real estate firm.
- *Done when:* a test number sends and receives on Cloud API, and the review is submitted.

**Phase 1, weeks 1–3: foundation**

- Monorepo (`apps/web`, `apps/api`, `apps/worker`, `packages/funnel-engine`, `packages/db`); Docker Compose; CI.
- Prisma schema for the tables above; row-level security; seed data for two tenants.
- Auth.js with roles; agency admin can create tenants and invite users.
- Webhook endpoint: signature check (`X-Hub-Signature-256`), dedupe, enqueue; outbound send queue with retries and rate limits.
- Contacts, conversations and a basic inbox; consent log and STOP handling.
- *Done when:* `TENANT_ISOLATION`, `WEBHOOK_IDEMPOTENT` and `OPT_OUT_IS_FINAL` tests pass in CI, and a human can chat with a test number from the inbox.

**Phase 2, weeks 4–6: funnel engine and CRM**

- Funnel definition schema (stages, steps: message, question, buttons, list, condition, wait, handover, webhook).
- Interpreter: one lead, one current step; advance on reply, button or timer; scoring rules from config.
- Template sync from Meta and template picker; 24-hour window tracking.
- Stage-list editor with step forms; publish creates an immutable version.
- Lead pipeline board, lead profile, tasks, owner assignment.
- *Done when:* the real estate template runs end to end on WhatsApp with no AI, and `WINDOW_RESPECTED`, `NO_SEND_WITHOUT_CONSENT` and `PUBLISHED_FUNNEL_IMMUTABLE` pass.

**Phase 3, weeks 7–9: AI layer**

- `LlmProvider` with Claude and OpenAI adapters; `ai_call` metering.
- Knowledge base upload, chunking, embeddings, retrieval; `kb_fact` editor.
- AI steps: answer a question, extract fields, suggest a score, summarise for the rep.
- Guardrails: intent scope, fact check, confidence threshold, handover triggers (keyword, low confidence, high score, request for a person).
- AI funnel wizard: description in, funnel draft out, review screen, approve.
- Calendar link and Razorpay payment link steps.
- *Done when:* `AI_QUOTES_ONLY_FACTS` passes on a set of 50 adversarial prompts with no leaked invented price, and the wizard's draft for a dental clinic needs fewer than 10 manual edits.

**Phase 4, weeks 10–11: follow-ups, analytics, onboarding**

- Follow-up timers per stage with quiet hours (no sends 9 pm–9 am) and a cap per contact per week.
- Analytics: leads by source, stage conversion, response time, handover rate, Meta message cost by category.
- Embedded Signup flow in the client portal (after Tech Provider approval).
- The two remaining templates: clinic appointment and coaching admission.
- *Done when:* a weekly PDF or link report for the pilot client generates from real data.

**Phase 5, week 12: pilot launch**

- Load test: 5,000 inbound messages in 10 minutes with no loss.
- Backups with a tested restore; error alerts; queue dashboard.
- Pilot client goes live on its own number with one click-to-WhatsApp ad.
- *Done when:* the pilot has 2 weeks of live traffic, zero policy flags and a quality rating that stays green.

## Risks

The biggest risk is not technical: Meta controls access, pricing and policy, and can change any of them at short notice.

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Tech Provider or app review is slow or rejected | Medium | Blocks multi-client onboarding | Apply in week 0; pilot runs on a number under Min Murasu's own app; BSP as fallback |
| Meta reads the assistant as general-purpose | Low | Number or app banned | Strict intent scope, deflect off-topic, log every AI reply, no "ask me anything" copy |
| Client numbers get low quality ratings from spammy campaigns | High | Messaging limits cut, number blocked | Consent required, weekly cap, quiet hours, quality rating shown on the dashboard with auto-pause |
| Message and AI costs eat the margin | Medium | Losses on heavy users | Meter per tenant from Phase 1; plan caps; overage billed at cost plus a margin |
| AI states a wrong price or promise | Medium | Legal and trust damage for the client | `AI_QUOTES_ONLY_FACTS`, handover on low confidence, client signs off the fact table |
| Personal data leak across tenants | Low | Severe, under the DPDP Act | Row-level security, isolation tests in CI, encrypted tokens, audit log |
| Scope creep from the full brief | High | MVP slips past 12 weeks | Gate reviews; anything not in the v1 column waits |
| Crowded Indian market (AiSensy, Interakt, Wati, Gupshup) | High | Price pressure | Sell funnels and done-for-you setup per vertical, not messaging per message |
