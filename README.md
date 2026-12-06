# FlowReach AI — MIN MURASU WhatsApp Automation

The product behind the **AI & Business Automation** services page
(`minmurasu.digital/services/ai-business-automation`). This first release delivers the
**Starter Flow** promise end to end: one client, one WhatsApp workflow (**Lead Reply**),
running on the official Meta WhatsApp Cloud API, with an inbox, human takeover,
leads list and opt-out handling.

Until you have Meta access, every client runs in **mock mode**: the whole pipeline runs,
but nothing is sent to a real phone. A built-in **Simulator** lets you chat as a customer.

## What works today

| Page promise | Status |
| --- | --- |
| Official WhatsApp Business API | Cloud API sender + signed webhook (`X-Hub-Signature-256`) |
| Instant replies to enquiries | Lead Reply workflow: welcome with buttons → price list PDF or call booking → team alert |
| Follow-ups | Timed nudge (free-form inside 24 h, approved template after) |
| Human handover / shared inbox | "agent" keyword or button → handover; team reply takes over; hand back to automation |
| Opt-in only, STOP honoured | Consent states + log; STOP/START keywords; nothing sent after opt-out |
| Your number, your data | Per-client WhatsApp account, encrypted access token (AES-256-GCM), audit log |
| Leads with scores | Lead list with status, step, score and captured answers |
| Price lists, catalogues, decks | Documents library per client: upload PDFs, choose which ones the workflow sends and the button label |
| Visual Workflow Editor & 6 Templates | In-app step editor with immutable versioning + rollback; 6 industry packs (Clinics, E-commerce COD, Real Estate, Education, B2B/SaaS, Lead Reply) |
| Per-Client CRM Outbound Webhooks | Signed HMAC-SHA256 webhooks (`lead.created`, `lead.updated`, `lead.handover`, `lead.opted_out`) for `minmurasu-crm.vercel.app`, n8n, HubSpot, or Zoho + 1-click **Send test event** in Settings |
| Multi-client agency portal | Agency admin onboards clients via the `+ Add Client` modal (industry template auto-match, Mock/Live WhatsApp setup, optional client owner login) + live insights dashboard |
| Vercel Serverless Ready | Inline queue mode (`INLINE_QUEUE=true`) + `/api/cron/timers` — runs on Vercel + Neon/Supabase without Redis |
| UX, Secret & Performance Polish | Startup `validateEnv()` guard, `React.cache` auth deduplication, `next/font` Inter, shimmer skeletons, smooth transitions, toast notifications, mobile thumb-zone bottom bar |

**Sales & Marketing Deck:** 10-slide client deck at [`docs/FlowReach-AI-Sales-Deck.pdf`](docs/FlowReach-AI-Sales-Deck.pdf) (editable source: [`docs/sales-deck.html`](docs/sales-deck.html)).

**Not built yet** (see Roadmap): AI assistant on the client's FAQs (pgvector); two-way CRM-triggered WhatsApp templates; Embedded Signup.

## Run it on your PC

Needs **Node 20.12+** and **Docker Desktop**.

```bash
cp .env.example .env          # then set SESSION_SECRET, APP_ENCRYPTION_KEY, SEED_ADMIN_PASSWORD
docker compose up -d          # Postgres (port 5433) + Redis (port 6381)
npm install
npm run db:push               # create tables
npm run db:seed               # admin user + "Demo Business" client in mock mode

npm run dev                   # app on http://localhost:3100
npm run worker                # second terminal: processes messages, sends and timers
```

Sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, open **Demo Business → Simulator**,
and type `Hi`. Try the buttons, type `agent` to hand over, or `STOP` to opt out.

On Windows PowerShell, use `copy .env.example .env` for the first line. After your initial `db:push` and `db:seed`, you can double-click **`app-run.bat`** to start Docker, the worker, and Next.js together.
Generate secrets with `openssl rand -base64 32`, or any long random string.

## Tests

```bash
npm test          # 42 unit tests: funnel engine, templates, CRM webhooks, send guards, env safety, webhooks
npm run smoke     # 19 end-to-end checks against a running app + worker (seeded database)
npm run typecheck
```

`npm run smoke` needs `WA_APP_SECRET` and `WA_VERIFY_TOKEN` set in `.env`, since it sends signed webhooks.

## Deploy to Vercel (Serverless)

See **[docs/vercel-deploy.md](docs/vercel-deploy.md)** and **`.env.vercel.example`**: deploy directly to Vercel + Neon/Supabase Postgres with `INLINE_QUEUE="true"` (no Redis or separate worker needed; `/api/cron/timers` handles follow-ups).

## Deploy to a server

See **[DEPLOY.md](DEPLOY.md)**: one Ubuntu server with Docker runs the web app, worker,
Postgres, Redis and Caddy (automatic HTTPS). `GET /api/health` reports database and Redis status.

## Going live with Meta (when ready)

1. **Meta Business account:** verify Min Murasu (or the client) in Meta Business Manager.
2. **Developer app:** at developers.facebook.com create an app → add **WhatsApp**.
   It gives a free test number, a **Phone number ID** and a **WhatsApp Business Account ID**.
3. **Permanent token:** in Business Settings → System users, create a system user with
   `whatsapp_business_messaging` and `whatsapp_business_management`, and generate a token.
4. **Webhook:** expose the app over HTTPS (deploy it with [DEPLOY.md](DEPLOY.md), or use a tunnel such as
   `cloudflared` or `ngrok` in development). In the app's WhatsApp → Configuration, set the callback URL to
   `https://YOUR-DOMAIN/api/webhooks/whatsapp`, the verify token to `WA_VERIFY_TOKEN`,
   and subscribe to **messages**. Put the app's **App secret** in `WA_APP_SECRET`.
5. **Template:** create and get approval for a utility template named `lead_follow_up`
   (used for follow-ups after the 24-hour window closes).
6. **Connect:** in FlowReach, open the client's **Settings → WhatsApp connection**, choose
   **Live**, and enter the Phone number ID, WABA ID and token. The token is stored encrypted.
7. Message the number from your phone. Replies arrive within seconds.

To onboard many clients from your own portal later, apply as a Meta **Tech Provider** and add
**Embedded Signup** (Roadmap, phase 4).

## How it works

```
WhatsApp → Meta Cloud API → POST /api/webhooks/whatsapp (signature check)
        → queue "fr-inbound" → worker: contact, consent, dedupe, funnel engine
        → queue "fr-outbound" → send rules (window, consent, opt-out) → Cloud API or mock
        → queue "fr-timers"  → follow-ups
```

* `src/engine/` — the **funnel engine**: pure, deterministic functions with no database or network.
  A workflow is JSON data (`src/engine/templates/lead-reply.ts`), validated with zod
  (button titles ≤ 20 characters, ≤ 3 buttons, no routes to unknown steps).
* `src/engine/guards.ts` — every outbound message passes `canSend()`.
* `src/services/automation.ts` — webhook handling, inbound processing, executing engine actions.
* `src/services/outbound.ts` — the send worker; retries on 429/5xx with backoff.
* `src/db/schema.ts` — Drizzle schema (Postgres). Every business table has `tenant_id`.
* `src/app/` — Next.js admin: login, clients, inbox, leads, simulator, settings.

### Invariants (each covered by tests)

| Invariant | Where |
| --- | --- |
| `WINDOW_RESPECTED` — no free-form message after 24 h | `guards.ts`, unit + follow-up logic |
| `NO_SEND_WITHOUT_CONSENT` — marketing needs opt-in | `guards.ts` |
| `OPT_OUT_IS_FINAL` — only the confirmation after STOP | `guards.ts`, smoke test |
| `WEBHOOK_IDEMPOTENT` — Meta retries change nothing | unique `wa_message_id`, smoke test |
| `PUBLISHED_FUNNEL_IMMUTABLE` — edits create a new version | `services/funnels.ts` |
| Tenant scoping — users only see their clients | `lib/auth.ts` `requireTenant()` |

## Roadmap (from the services page)

1. **More workflows:** COD order confirmation, abandoned-cart recovery, appointment reminders
   with reschedule, shipping updates — as templates on the same engine.
2. **AI assistant (Growth plan):** answers only from the client's approved FAQs and price list
   (pgvector is already in the Docker image), hands over when unsure.
3. **Sync:** Google Sheets and one CRM (Zoho or HubSpot) via webhooks.
4. **Onboarding:** Meta Tech Provider + Embedded Signup; workflow editor in the UI.
5. **Analytics and reports:** leads by source, stage conversion, response time, message cost.
6. **Hardening:** Postgres row-level security as a second tenant wall, rate limits, backups.
