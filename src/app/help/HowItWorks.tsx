/**
 * Help → "How it works". Explains the message pipeline for agency staff and clients:
 * the path of one message, a worked example, where to see it, statuses, mock vs live.
 */

type Node = { title: string; body: string; tone: "contact" | "system" | "guard" };

const PIPELINE: Node[] = [
  { title: "Customer messages", body: "Types or taps a button on WhatsApp (or in the Simulator).", tone: "contact" },
  { title: "Webhook receives it", body: "Meta's signature is checked and the message is queued. Answers Meta instantly.", tone: "system" },
  { title: "Worker runs the workflow", body: "Saves the contact, skips duplicates, moves the lead to its next step and updates the score.", tone: "system" },
  { title: "Send rules check", body: "Opted out? Outside 24 hours? Missing consent? The reply is blocked with a reason.", tone: "guard" },
  { title: "Reply delivered", body: "Sent through the Meta Cloud API (or kept local in mock mode), with live status updates.", tone: "contact" },
];

const TONE: Record<Node["tone"], string> = {
  contact: "border-wa/40 bg-emerald-50",
  system: "border-brand/30 bg-sky-50",
  guard: "border-accent/40 bg-orange-50",
};
const TONE_DOT: Record<Node["tone"], string> = { contact: "bg-wa", system: "bg-brand", guard: "bg-accent" };

const EXAMPLE: { when: string; who: "Customer" | "FlowReach" | "Team"; what: string }[] = [
  { when: "Start", who: "Customer", what: "Sends \"Hi, I saw your ad\"." },
  { when: "Seconds later", who: "FlowReach", what: "Creates the contact (consent: implied, because they wrote first) and a new lead. Sends the welcome with three buttons. Score 10." },
  { when: "If no reply in 60 min", who: "FlowReach", what: "Sends one friendly nudge. After 24 hours it can only use the approved lead_follow_up template." },
  { when: "Customer taps", who: "Customer", what: "\"Book a Call\". The pending nudge is cancelled." },
  { when: "Seconds later", who: "FlowReach", what: "Asks which day and time suits them." },
  { when: "Customer replies", who: "Customer", what: "\"Tomorrow 11 AM\"." },
  { when: "Seconds later", who: "FlowReach", what: "Saves preferred_time, adds 30 points, confirms to the customer and records a team alert on the lead." },
  { when: "Any time", who: "Team", what: "If the customer types \"agent\", automation pauses and the chat shows Needs reply in the Inbox." },
];

const WHO_STYLE = {
  Customer: "bg-emerald-100 text-emerald-800",
  FlowReach: "bg-sky-100 text-sky-800",
  Team: "bg-orange-100 text-orange-800",
};

const WHERE = [
  { tab: "Simulator", text: "Chat as a customer in mock mode. Uses the same webhook, queue and workflow as real WhatsApp." },
  { tab: "Inbox", text: "Every conversation. Take over a chat, reply as a person, hand it back to automation." },
  { tab: "Leads", text: "Status, current step, score and the answers each lead gave, such as preferred call time." },
  { tab: "Settings", text: "Business name, price list link, workflow on/off, and the WhatsApp connection (mock or live)." },
];

const STATUSES = [
  { label: "Queued", style: "bg-slate-100 text-slate-700", text: "Waiting for the worker to send it. Stuck here means the worker isn't running." },
  { label: "Sent", style: "bg-sky-100 text-sky-800", text: "Accepted by Meta (or by the mock sender)." },
  { label: "Delivered", style: "bg-emerald-100 text-emerald-800", text: "Reached the customer's phone. Live mode only." },
  { label: "Read", style: "bg-emerald-200 text-emerald-900", text: "Opened by the customer, if they have read receipts on. Live mode only." },
  { label: "Blocked", style: "bg-orange-100 text-orange-800", text: "Stopped by a send rule: opted out, 24-hour window closed, or no consent. The reason is shown under the message." },
  { label: "Failed", style: "bg-red-100 text-red-800", text: "Meta refused it, for example a wrong token or an unapproved template. Meta's error text is shown." },
];

const MODES = [
  { row: "Messages reach a real phone", mock: "No", live: "Yes" },
  { row: "Simulator", mock: "Available", live: "Turned off" },
  { row: "Delivered and Read statuses", mock: "No (stays Sent)", live: "Yes" },
  { row: "Meta setup needed", mock: "None", live: "Phone number ID, WABA ID, token, webhook" },
  { row: "Cost per message", mock: "Free", live: "Meta's per-message rates" },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="card scroll-mt-20 space-y-8">
      <div>
        <h2 className="text-lg font-black text-navy">1. How the App Works</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          A customer message gets an automatic reply within seconds. The webhook only receives and queues messages,
          so Meta always gets a fast answer; a background <strong>worker</strong> does the thinking and sending.
        </p>
      </div>

      {/* Pipeline */}
      <div>
        <h3 className="mb-3 text-sm font-black text-navy">The path of one message</h3>
        <ol className="flex flex-col gap-2 lg:flex-row lg:items-stretch lg:gap-0">
          {PIPELINE.map((n, i) => (
            <li key={n.title} className="flex flex-col items-stretch lg:flex-1 lg:flex-row lg:items-center">
              <div className={`h-full flex-1 rounded-xl border p-3.5 ${TONE[n.tone]}`}>
                <div className="flex items-center gap-2">
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white ${TONE_DOT[n.tone]}`}>
                    {i + 1}
                  </span>
                  <p className="text-xs font-black text-navy">{n.title}</p>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{n.body}</p>
              </div>
              {i < PIPELINE.length - 1 && (
                <span aria-hidden="true" className="self-center px-1.5 py-0.5 text-lg font-black text-slate-300">
                  <span className="lg:hidden">↓</span>
                  <span className="hidden lg:inline">→</span>
                </span>
              )}
            </li>
          ))}
        </ol>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-dashed border-slate-300 p-3.5">
            <p className="text-xs font-black text-navy">⏱ Timers run alongside</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              When a step waits for an answer, a follow-up is scheduled (60 min after the welcome, 120 min after asking for a call
              time). Any reply cancels it.
            </p>
          </div>
          <div className="rounded-xl border border-dashed border-slate-300 p-3.5">
            <p className="text-xs font-black text-navy">🙋 People can step in any time</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              &ldquo;agent&rdquo;, &ldquo;human&rdquo; or the <em>Talk to our team</em> button hands the chat over. A team reply from the
              Inbox also pauses automation until someone clicks <em>Hand back</em>.
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-wa" /> WhatsApp side</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-brand" /> FlowReach processing</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" /> Compliance check</span>
        </div>
      </div>

      {/* Worked example */}
      <div>
        <h3 className="mb-3 text-sm font-black text-navy">Example: one enquiry from start to finish</h3>
        <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
          {EXAMPLE.map((e, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-slate-400" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{e.when}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${WHO_STYLE[e.who]}`}>{e.who}</span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{e.what}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[11px] text-slate-500">
          Team alerts are currently recorded in the lead&apos;s history. Alerts to your team by WhatsApp or email are planned.
        </p>
      </div>

      {/* Where you see it */}
      <div>
        <h3 className="mb-3 text-sm font-black text-navy">Where you see it in the app</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {WHERE.map((w) => (
            <div key={w.tab} className="rounded-xl border border-slate-200 p-3.5">
              <p className="inline-block rounded-lg bg-navy px-2 py-0.5 text-[11px] font-bold text-white">{w.tab}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{w.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Message statuses */}
      <div>
        <h3 className="mb-3 text-sm font-black text-navy">What a message status means</h3>
        <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {STATUSES.map((s) => (
            <div key={s.label} className="flex items-start gap-3">
              <dt className={`w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${s.style}`}>{s.label}</dt>
              <dd className="text-xs leading-relaxed text-slate-600">{s.text}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Mock vs live */}
      <div>
        <h3 className="mb-3 text-sm font-black text-navy">Mock mode vs Live mode</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-bold" />
                <th className="py-2 pr-4 font-bold">Mock (testing)</th>
                <th className="py-2 font-bold">Live (Meta Cloud API)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {MODES.map((m) => (
                <tr key={m.row}>
                  <td className="py-2 pr-4 font-semibold text-navy">{m.row}</td>
                  <td className="py-2 pr-4">{m.mock}</td>
                  <td className="py-2">{m.live}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
        <strong>Keep two things running.</strong> The web app (<code>npm run dev</code>) receives messages and shows the screens;
        the worker (<code>npm run worker</code>, in a second terminal) sends replies and runs timers. If the worker is stopped,
        messages wait as <strong>Queued</strong> and are sent as soon as it starts again.
      </div>
    </section>
  );
}
