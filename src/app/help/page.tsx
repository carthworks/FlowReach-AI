import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { currentUser } from "@/lib/auth";
import HowItWorks from "./HowItWorks";

const SECTIONS = [
  { id: "how-it-works", label: "How it works" },
  { id: "quick-start", label: "Quick start" },
  { id: "workflow", label: "Lead Reply flow" },
  { id: "configure", label: "What to configure" },
  { id: "templates", label: "Workflows & templates" },
  { id: "crm-webhooks", label: "CRM webhooks" },
  { id: "go-live", label: "Go live with Meta" },
  { id: "vercel", label: "Deploy on Vercel" },
  { id: "env", label: "Environment (.env)" },
  { id: "rules", label: "Safety & troubleshooting" },
];

export default async function HelpPage() {
  const user = await currentUser();

  return (
    <div>
      <AppHeader user={user} />

      <div className="mx-auto grid max-w-7xl gap-6 p-6 pb-16 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <aside className="card p-3 lg:sticky lg:top-20">
          <p className="px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Contents
          </p>
          <nav className="flex flex-wrap gap-1 lg:flex-col">
            {SECTIONS.map((s, idx) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-navy"
              >
                <span className="text-[11px] font-bold text-slate-400">{idx + 1}.</span>
                <span>{s.label}</span>
              </a>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 space-y-6">
        {/* Hero */}
        <section className="card bg-navy text-white">
          <p className="text-xs font-bold uppercase tracking-wider text-accent">Help &amp; How-To Guide</p>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">How FlowReach AI Works</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-200">
            FlowReach AI is a multi-client WhatsApp sales funnel platform built on the official Meta WhatsApp Cloud API.
            Every client gets an isolated workspace with automated replies, follow-up timers, lead scoring, a shared inbox
            for human takeover, and strict opt-out compliance.
          </p>
        </section>

        {/* 1. How it works */}
        <HowItWorks />

        {/* 2. Quick Start */}
        <section id="quick-start" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">2. Quick Start (Test in Mock Mode)</h2>
            <p className="text-sm text-slate-600">
              Every new client starts in <strong>Mock mode</strong> — the full automation pipeline runs locally without sending real WhatsApp messages.
            </p>
          </div>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>
              Open <strong>Clients</strong> (<code>/dashboard</code>) and select <strong>Demo Business</strong>, or click <strong>+ Add Client</strong> (Agency Admin) to open the onboarding modal — pick an industry (auto-matches the starter workflow template), choose Mock or Live Meta API, and optionally create a client-owner login.
            </li>
            <li>
              Go to the <strong>Simulator</strong> tab and send <code>Hi</code> to trigger the welcome message and interactive buttons.
            </li>
            <li>
              Click <strong>Send Price List</strong> or <strong>Book a Call</strong> to watch the workflow respond and score the lead.
            </li>
            <li>
              Type <code>agent</code> (or click <strong>Talk to our team</strong>) to trigger a human handover. Open the <strong>Inbox</strong> tab to reply manually or hand the conversation back to automation.
            </li>
            <li>
              Type <code>STOP</code> to test opt-out handling (automation stops immediately) and <code>START</code> to opt back in.
            </li>
            <li>
              Check the <strong>Leads</strong> tab to view lead status, current step, score, and captured fields like preferred call time.
            </li>
          </ol>
        </section>

        {/* 3. Built-in Lead Reply Workflow */}
        <section id="workflow" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">3. Built-in &ldquo;Lead Reply&rdquo; Workflow</h2>
            <p className="text-sm text-slate-600">
              New clients are provisioned with the <strong>Lead Reply</strong> funnel automatically:
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-bold">Step</th>
                  <th className="py-2 pr-4 font-bold">What happens</th>
                  <th className="py-2 pr-4 font-bold">Score</th>
                  <th className="py-2 font-bold">Follow-up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-navy">Welcome</td>
                  <td className="py-2.5 pr-4">Greets lead with buttons: <em>Send Price List</em>, <em>Book a Call</em>, <em>Talk to our team</em>.</td>
                  <td className="py-2.5 pr-4">+10</td>
                  <td className="py-2.5">60 min nudge (uses <code>lead_follow_up</code> template after 24h)</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-navy">Send documents</td>
                  <td className="py-2.5 pr-4">Sends the PDFs ticked in Settings (price list, catalogues, decks) and asks if they want to book a call.</td>
                  <td className="py-2.5 pr-4">+10</td>
                  <td className="py-2.5">—</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-navy">Book a Call</td>
                  <td className="py-2.5 pr-4">Asks for preferred day &amp; time, saves it to <code>preferred_time</code>, and records a team alert on the lead.</td>
                  <td className="py-2.5 pr-4">+30</td>
                  <td className="py-2.5">120 min nudge if no reply</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold text-navy">Human Handover</td>
                  <td className="py-2.5 pr-4">Pauses automation and flags the conversation in <strong>Inbox</strong> as needing a reply.</td>
                  <td className="py-2.5 pr-4">—</td>
                  <td className="py-2.5">Paused until handed back</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. What to Configure */}
        <section id="configure" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">4. What to Configure (Client Settings)</h2>
            <p className="text-sm text-slate-600">
              Open any client and click the <strong>Settings</strong> tab. Only Agency Admins and client Owners can update settings.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="text-sm font-black text-navy">Workflow Settings</h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                <li>
                  <strong>Business name used in messages:</strong> Replaces <code>{"{{config.businessName}}"}</code> in welcome and closing texts.
                </li>
                <li>
                  <strong>First button label:</strong> What the first welcome button says, up to 20 characters (for example <em>Get Catalogues</em>).
                </li>
                <li>
                  <strong>Documents to send:</strong> Tick up to 5 PDFs from the <strong>Documents</strong> library (price list, product catalogue, marketing deck, brochure). They are sent in the order listed when a customer taps the button. With none ticked, the customer is told your team will share details and your team is alerted.
                </li>
                <li>
                  <strong>Workflow is on:</strong> Uncheck to temporarily pause automated replies for this client without deleting the workflow.
                </li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="text-sm font-black text-navy">WhatsApp Connection</h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                <li>
                  <strong>Mode:</strong> Keep <code>Mock</code> for testing via Simulator; switch to <code>Live</code> when ready to connect Meta Cloud API.
                </li>
                <li>
                  <strong>Phone number ID:</strong> Numeric ID from Meta App → WhatsApp → API Setup (required for Live mode).
                </li>
                <li>
                  <strong>WABA ID &amp; Display number:</strong> Your WhatsApp Business Account ID and public phone number shown in the header.
                </li>
                <li>
                  <strong>Access token:</strong> Permanent Meta System User token. Encrypted at rest using AES-256-GCM and never logged.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 4. Visual Workflow Editor & Industry Templates */}
        <section id="templates" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">5. Visual Workflow Editor &amp; Industry Templates</h2>
            <p className="text-sm text-slate-600">
              Open any client and click the <strong>Workflows</strong> tab to customize every step without touching code, or install a ready-to-launch industry pack.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { ind: "Services & Local", name: "Lead Reply", desc: "Welcome → Price list / PDFs or call booking → team alert." },
              { ind: "Clinics & Diagnostics", name: "Clinic Appointment Booking", desc: "Consultation intake → preferred slot → reception alert." },
              { ind: "E-Commerce & D2C", name: "COD Order Confirmation", desc: "Confirm COD, update delivery address, or capture cancel reason." },
              { ind: "Real Estate", name: "Real Estate Site Visit", desc: "Project brochure → budget qualification → site visit slot." },
              { ind: "Education & Coaching", name: "Education & Counseling", desc: "Course brochure → program interest → counseling call." },
              { ind: "B2B & SaaS", name: "B2B & SaaS Demo Booking", desc: "Product deck → company & team size → live demo slot." },
            ].map((t) => (
              <div key={t.name} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-brand">{t.ind}</p>
                <p className="mt-0.5 text-xs font-bold text-navy">{t.name}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">{t.desc}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-sky-50 p-3.5 text-xs text-slate-700">
            <strong>Safe Immutable Versioning:</strong> Clicking <strong>Publish New Version</strong> creates a new version (<code>v2</code>, <code>v3</code>…) without breaking leads already in progress. You can restore any earlier version with one click.
          </div>
        </section>

        {/* 6. CRM & External Webhooks */}
        <section id="crm-webhooks" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">6. Connecting MIN MURASU CRM &amp; External Webhooks</h2>
            <p className="text-sm text-slate-600">
              Forward WhatsApp leads, scores, captured answers, and opt-outs in real time to <strong>MIN MURASU CRM</strong> (<code>minmurasu-crm.vercel.app</code>), n8n, HubSpot, or Zoho.
            </p>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-xs text-slate-700">
            <li>Open the client&apos;s <strong>Settings → CRM &amp; External Webhook Integration</strong> card.</li>
            <li>Paste your receiver URL (e.g. <code>https://minmurasu-crm.vercel.app/api/integrations/flowreach/webhook</code>) and a shared <strong>Signing secret</strong> (stored encrypted with AES-256-GCM).</li>
            <li>Choose which events to forward: <code>lead.created</code>, <code>lead.updated</code>, <code>lead.handover</code>, and <code>lead.opted_out</code>.</li>
            <li>Click <strong>Save CRM webhook</strong>, then click <strong>Send test event</strong> to verify live HTTP delivery.</li>
          </ol>
          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
            <strong>Security &amp; Headers:</strong> Every <code>POST</code> includes <code>X-FlowReach-Event</code>, <code>X-FlowReach-Delivery</code>, and <code>X-FlowReach-Signature: sha256=&lt;HMAC-SHA256&gt;</code>. Deliveries use a 5-second timeout so CRM latency never slows down WhatsApp replies.
          </div>
        </section>

        {/* 7. Going Live with Meta */}
        <section id="go-live" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">7. Going Live with Meta WhatsApp Cloud API</h2>
            <p className="text-sm text-slate-600">
              Complete these steps when connecting a real business WhatsApp number:
            </p>
          </div>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>
              <strong>Verify Meta Business Account:</strong> Complete business verification in Meta Business Manager.
            </li>
            <li>
              <strong>Create a Meta Developer App:</strong> At <code>developers.facebook.com</code>, create a Business app and add the <strong>WhatsApp</strong> product to get a <strong>Phone number ID</strong> and <strong>WABA ID</strong>.
            </li>
            <li>
              <strong>Generate a Permanent Token:</strong> In Business Settings → System Users, create a system user with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code> permissions, then generate a permanent access token.
            </li>
            <li>
              <strong>Configure Webhook:</strong> Expose FlowReach over HTTPS (production domain, or <code>cloudflared</code> / <code>ngrok</code> for local testing). In WhatsApp → Configuration, set the Callback URL to <code>https://YOUR-DOMAIN/api/webhooks/whatsapp</code>, set Verify Token to your <code>WA_VERIFY_TOKEN</code>, subscribe to <strong>messages</strong>, and copy your App Secret into <code>WA_APP_SECRET</code> in <code>.env</code>.
            </li>
            <li>
              <strong>Create Utility Template:</strong> Submit and get approval for a utility template named <code>lead_follow_up</code> (English) for follow-ups sent outside the 24-hour window.
            </li>
            <li>
              <strong>Switch Client to Live:</strong> In client <strong>Settings → WhatsApp connection</strong>, select <strong>Live</strong>, paste the Phone number ID, WABA ID, and permanent token, then click <strong>Save connection</strong>.
            </li>
          </ol>
        </section>

        {/* 6. Deploying on Vercel */}
        <section id="vercel" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">8. Deploying on Vercel (Serverless Mode)</h2>
            <p className="text-sm text-slate-600">
              FlowReach AI runs natively on Vercel with a managed PostgreSQL database (Neon, Supabase, or Prisma Postgres) — no Redis server or background worker needed.
            </p>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-xs text-slate-700">
            <li>Set <code>DATABASE_URL</code>, <code>INLINE_QUEUE=&quot;true&quot;</code>, <code>SESSION_SECRET</code>, <code>APP_ENCRYPTION_KEY</code>, and <code>CRON_SECRET</code> in Vercel Project Settings (see <code>.env.vercel.example</code>).</li>
            <li>Push the schema &amp; seed once: <code>npm run db:push</code> and <code>npm run db:seed</code>.</li>
            <li><code>vercel.json</code> schedules <code>/api/cron/timers</code> for follow-up nudges, and <code>/api/health</code> reports <code>queue: &quot;inline&quot;</code>.</li>
            <li>For live PDFs on Vercel, host your PDF at a public <code>https://</code> URL (e.g., R2, S3, or Vercel Blob) and paste it in <strong>Settings</strong>.</li>
          </ol>
        </section>

        {/* 7. Environment Variables */}
        <section id="env" className="card scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-black text-navy">9. Environment Configuration (<code>.env</code>)</h2>
            <p className="text-sm text-slate-600">
              Server-level settings live in <code>.env</code> (copied from <code>.env.example</code>). Restart the app and worker after any edit.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-bold">Variable</th>
                  <th className="py-2 pr-4 font-bold">Purpose</th>
                  <th className="py-2 font-bold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">DATABASE_URL</td>
                  <td className="py-2 pr-4">PostgreSQL connection string</td>
                  <td className="py-2">Docker Compose defaults to port <code>5433</code></td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">REDIS_URL / INLINE_QUEUE</td>
                  <td className="py-2 pr-4">Queue backend (Redis/BullMQ locally, or inline on Vercel)</td>
                  <td className="py-2">Docker Compose uses port <code>6381</code>; set <code>INLINE_QUEUE=&quot;true&quot;</code> for serverless</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">CRON_SECRET / APP_URL</td>
                  <td className="py-2 pr-4">Secures <code>/api/cron/timers</code> &amp; sets public URL for document links</td>
                  <td className="py-2"><code>APP_URL</code> auto-detects <code>VERCEL_PROJECT_PRODUCTION_URL</code> on Vercel</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">SESSION_SECRET</td>
                  <td className="py-2 pr-4">Signs login session cookies (JWT)</td>
                  <td className="py-2">Use a strong 32-byte random string</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">APP_ENCRYPTION_KEY</td>
                  <td className="py-2 pr-4">Encrypts saved WhatsApp access tokens</td>
                  <td className="py-2">Keep stable; changing it invalidates stored tokens</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">WA_APP_SECRET / WA_VERIFY_TOKEN</td>
                  <td className="py-2 pr-4">Validates Meta webhook signatures &amp; handshake</td>
                  <td className="py-2">Required for Live mode and <code>npm run smoke</code></td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono font-semibold text-navy">SEED_ADMIN_EMAIL / PASSWORD</td>
                  <td className="py-2 pr-4">First agency admin created by <code>npm run db:seed</code></td>
                  <td className="py-2">Password must be changed from <code>change-me</code> before seeding</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 7. Compliance & Troubleshooting */}
        <section id="rules" className="card scroll-mt-20 space-y-4">
          <h2 className="text-lg font-black text-navy">10. Compliance Rules &amp; Troubleshooting</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 text-xs text-slate-700">
              <h3 className="text-sm font-bold text-navy">Built-in WhatsApp Guardrails</h3>
              <ul className="list-disc space-y-1.5 pl-4">
                <li><strong>24-Hour Window:</strong> Free-form replies are blocked once 24 hours have passed since the customer&apos;s last message; approved templates are used instead.</li>
                <li><strong>Opt-Out Is Final:</strong> Sending <code>STOP</code> logs an opt-out and blocks all future messages until the customer sends <code>START</code>.</li>
                <li><strong>Human Takeover:</strong> Replying from <strong>Inbox</strong> automatically pauses automation for that contact until you hand it back.</li>
                <li><strong>Tenant Isolation:</strong> Each client has separate contacts, leads, workflows, credentials, and audit logs.</li>
              </ul>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <h3 className="text-sm font-bold text-navy">Common Issues</h3>
              <ul className="list-disc space-y-1.5 pl-4">
                <li><strong>No reply in Simulator (local PC):</strong> Run <code>app-run.bat</code> on Windows (or start <code>npm run worker</code> alongside <code>npm run dev</code>) and ensure Docker Compose is up.</li>
                <li><strong>Startup env error:</strong> FlowReach validates required secrets at boot — ensure <code>DATABASE_URL</code>, <code>SESSION_SECRET</code>, and <code>APP_ENCRYPTION_KEY</code> are set (16+ chars, not <code>change-me</code>).</li>
                <li><strong>Wrong email or password on login:</strong> Ensure <code>SEED_ADMIN_PASSWORD</code> in <code>.env</code> is not <code>change-me</code>, then run <code>npm run db:seed</code>.</li>
                <li><strong>Live messages not arriving:</strong> Verify webhook URL is HTTPS, <code>WA_APP_SECRET</code> matches Meta App Secret, and client Mode is set to <strong>Live</strong>.</li>
              </ul>
            </div>
          </div>
        </section>
      </main>
      </div>
    </div>
  );
}
