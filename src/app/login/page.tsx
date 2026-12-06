import Link from "next/link";
import Brand from "@/components/Brand";
import LoginForm from "./LoginForm";

const HIGHLIGHTS = [
  { title: "Visual Workflow Editor & 6 Industry Packs", desc: "Clinics, E-commerce COD, Real Estate, Education, B2B/SaaS & Lead Reply with immutable versioning." },
  { title: "Instant Replies & PDF Delivery", desc: "Interactive WhatsApp buttons, brochure/price-list PDFs, and timed follow-up nudges." },
  { title: "Shared Inbox & Real-Time CRM Sync", desc: "Jump into any chat with one click and stream scored leads to MIN MURASU CRM or n8n via signed webhooks." },
  { title: "Official Meta Cloud API Compliant", desc: "24-hour window enforcement, STOP opt-out finality, and AES-256-GCM encrypted tokens." },
];

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-[78vh] max-w-5xl items-center justify-center p-6">
      <div className="grid w-full gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-stretch">
        {/* Left: Product Overview */}
        <section className="card hidden flex-col justify-between bg-navy text-white md:flex">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-wa/20 px-3 py-1 text-[11px] font-bold text-green-300">
              <span className="h-2 w-2 rounded-full bg-wa" />
              Official Meta WhatsApp Cloud API
            </span>
            <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight">
              WhatsApp Sales Funnels &amp; Business Automation
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Multi-client automation workspace by <strong className="text-white">MIN MURASU</strong>. Configure
              workflows, test safely in Mock mode, and convert enquiries 24/7.
            </p>

            <ul className="mt-6 space-y-3">
              {HIGHLIGHTS.map((h) => (
                <li key={h.title} className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs font-bold text-white">{h.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{h.desc}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-300">
            <span>New to FlowReach AI?</span>
            <Link href="/help" className="font-bold text-accent hover:underline">
              Read Help &amp; Setup Guide →
            </Link>
          </div>
        </section>

        {/* Right: Sign In Form */}
        <section className="card flex flex-col justify-center space-y-5 shadow-sm">
          <div>
            <Brand />
            <h2 className="mt-4 text-xl font-black text-navy">Sign in to your workspace</h2>
            <p className="mt-1 text-xs text-slate-500">
              Access your agency portal, client inbox, leads, and workflow editor.
            </p>
          </div>

          <LoginForm />

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Need setup help?</span>
            <Link href="/help" className="font-semibold text-brand hover:underline">
              Help &amp; How-To Guide
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
