import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import ChatThread from "@/components/ChatThread";
import EmptyState from "@/components/EmptyState";
import { requireTenant } from "@/lib/auth";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { conversations as conversationsTable, leads, messages as messagesTable } from "@/db/schema";
import { handBack, sendReply, takeOver } from "./actions";

export default async function Inbox({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { tenantId } = await params;
  const { c } = await searchParams;
  await requireTenant(tenantId);

  const conversations = await db.query.conversations.findMany({
    where: eq(conversationsTable.tenantId, tenantId),
    orderBy: desc(conversationsTable.lastMessageAt),
    limit: 100,
    with: {
      contact: { with: { leads: { orderBy: desc(leads.updatedAt), limit: 1 } } },
      messages: { orderBy: desc(messagesTable.createdAt), limit: 1 },
    },
  });
  const selected = conversations.find((x) => x.id === c) ?? conversations[0];
  const messages = selected
    ? await db.query.messages.findMany({
        where: and(eq(messagesTable.tenantId, tenantId), eq(messagesTable.conversationId, selected.id)),
        orderBy: asc(messagesTable.createdAt),
        limit: 300,
      })
    : [];
  const lead = selected?.contact.leads[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <AutoRefresh seconds={4} />
      <aside className="card max-h-[75vh] overflow-y-auto p-0">
        {conversations.length === 0 && (
          <p className="p-5 text-sm text-slate-500">
            No conversations yet. Use the <Link className="font-semibold text-brand" href={`/t/${tenantId}/simulator`}>Simulator</Link> to send a test enquiry.
          </p>
        )}
        {conversations.map((conv) => {
          const l = conv.contact.leads[0];
          return (
            <Link
              key={conv.id}
              href={`/t/${tenantId}/inbox?c=${conv.id}`}
              className={`block border-b border-slate-100 px-4 py-3 hover:bg-slate-50 ${selected?.id === conv.id ? "bg-sky-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-bold text-navy">{conv.contact.name || `+${conv.contact.waId}`}</p>
                {l?.status === "handover" && !conv.humanTakeover && <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-white">Needs reply</span>}
                {conv.humanTakeover && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">Team</span>}
              </div>
              <p className="truncate text-xs text-slate-500">{conv.messages[0]?.text ?? ""}</p>
            </Link>
          );
        })}
      </aside>

      {selected ? (
        <section className="card flex max-h-[75vh] flex-col overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div>
              <p className="font-bold text-navy">{selected.contact.name || "Unknown"} · +{selected.contact.waId}</p>
              <p className="text-xs text-slate-500">
                Consent: {selected.contact.consent.replace("_", " ")}
                {lead && ` · Lead ${lead.status} · step "${lead.stepId}" · score ${lead.score}`}
              </p>
            </div>
            {selected.humanTakeover ? (
              <form action={handBack.bind(null, tenantId, selected.id)}>
                <button className="btn-ghost">Hand back to automation</button>
              </form>
            ) : (
              <form action={takeOver.bind(null, tenantId, selected.id)}>
                <button className="btn-ghost">Take over chat</button>
              </form>
            )}
          </div>
          <div className="flex flex-1 flex-col-reverse overflow-y-auto bg-chat">
            <ChatThread messages={messages} />
          </div>
          <form action={sendReply.bind(null, tenantId, selected.id)} className="flex gap-2 border-t border-slate-200 p-3">
            <input className="input" name="text" placeholder="Type a reply… (sending takes over the chat)" autoComplete="off" />
            <button className="btn-primary">Send</button>
          </form>
        </section>
      ) : (
        <section className="card">
          <EmptyState
            icon="💬"
            title="No conversation selected"
            description="Send a test message in the Simulator or wait for an incoming WhatsApp enquiry to see live threads here."
            actionLabel="Open Simulator"
            actionHref={`/t/${tenantId}/simulator`}
          />
        </section>
      )}
    </div>
  );
}
