import AutoRefresh from "@/components/AutoRefresh";
import ChatThread from "@/components/ChatThread";
import EmptyState from "@/components/EmptyState";
import { requireTenant } from "@/lib/auth";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, messages as messagesTable } from "@/db/schema";
import { simulateInbound } from "./actions";

export default async function Simulator({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ phone?: string; name?: string }>;
}) {
  const { tenantId } = await params;
  const sp = await searchParams;
  const { tenant } = await requireTenant(tenantId);
  const phone = (sp.phone ?? "919800000001").replace(/\D/g, "");
  const name = sp.name ?? "Test Customer";

  if (tenant.waAccount?.mode !== "mock") {
    return (
      <div className="card">
        <EmptyState
          icon="📡"
          title="Simulator is paused in Live mode"
          description="This client is connected to the live Meta WhatsApp Cloud API. Switch back to Mock mode in Settings if you want to run local test chats."
          actionLabel="Open Settings"
          actionHref={`/t/${tenantId}/settings`}
        />
      </div>
    );
  }

  const contact = await db.query.contacts.findFirst({
    where: and(eq(contacts.tenantId, tenantId), eq(contacts.waId, phone)),
    with: { conversation: true },
  });
  const messages = contact?.conversation
    ? await db.query.messages.findMany({
        where: and(eq(messagesTable.tenantId, tenantId), eq(messagesTable.conversationId, contact.conversation.id)),
        orderBy: asc(messagesTable.createdAt),
      })
    : [];
  // Buttons on the latest business message become tappable here, like on a phone.
  const lastOut = [...messages].reverse().find((m) => m.direction === "out");
  const buttons = ((lastOut?.payload ?? {}) as { buttons?: { id: string; title: string }[] }).buttons ?? [];
  const send = simulateInbound.bind(null, tenantId);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
      <AutoRefresh seconds={2} />
      <section className="space-y-4">
        <div className="card text-sm leading-relaxed text-slate-600">
          <h1 className="mb-1 text-lg font-black text-navy">Test the workflow as a customer</h1>
          Messages here go through the same webhook, queue and funnel engine as real WhatsApp messages. Keep the worker running
          (<code className="rounded bg-slate-100 px-1">npm run worker</code>). Try a button, type <b>agent</b> to hand over, or <b>STOP</b> to opt out.
        </div>
        <form method="get" className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="label" htmlFor="phone">Customer number</label>
            <input className="input" id="phone" name="phone" defaultValue={phone} />
          </div>
          <div>
            <label className="label" htmlFor="name">Customer name</label>
            <input className="input" id="name" name="name" defaultValue={name} />
          </div>
          <button className="btn-ghost">Switch customer</button>
        </form>
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-300 bg-white shadow-lg">
        <div className="flex items-center gap-2 bg-wa-dark px-4 py-3 text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-black">{tenant.name.slice(0, 1)}</div>
          <div>
            <p className="text-sm font-bold">{tenant.name}</p>
            <p className="text-[10px] text-emerald-100">Simulated chat with {name} (+{phone})</p>
          </div>
        </div>
        {/* column-reverse keeps the newest message in view, like a phone */}
        <div className="flex h-[460px] flex-col-reverse overflow-y-auto bg-chat">
          <ChatThread messages={messages} />
        </div>
        {buttons.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50 p-3">
            {buttons.map((b) => (
              <form key={b.id} action={send}>
                <input type="hidden" name="phone" value={phone} />
                <input type="hidden" name="name" value={name} />
                <input type="hidden" name="buttonId" value={b.id} />
                <input type="hidden" name="buttonTitle" value={b.title} />
                <button className="rounded-full border border-brand bg-white px-3 py-1.5 text-xs font-bold text-brand shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-sky-50 active:scale-95">{b.title}</button>
              </form>
            ))}
          </div>
        )}
        <form action={send} className="flex gap-2 border-t border-slate-200 p-3">
          <input type="hidden" name="phone" value={phone} />
          <input type="hidden" name="name" value={name} />
          <input className="input" name="text" placeholder={messages.length ? "Type a message" : "Say hi to start, e.g. \"Hi, I saw your ad\""} autoComplete="off" />
          <button className="btn rounded-full bg-wa px-4 text-white">Send</button>
        </form>
      </section>
    </div>
  );
}
