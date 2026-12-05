import type { Message } from "@/db/schema";

const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  failed: "Failed",
  blocked: "Blocked",
};

/** WhatsApp-style thread. Business messages on the right, the contact on the left. */
export default function ChatThread({ messages }: { messages: Message[] }) {
  if (messages.length === 0) {
    return <p className="p-6 text-center text-sm text-slate-500">No messages yet.</p>;
  }
  return (
    <div className="space-y-2 bg-chat p-4">
      {messages.map((m) => {
        const out = m.direction === "out";
        const p = (m.payload ?? {}) as { buttons?: { id: string; title: string }[]; url?: string; filename?: string };
        return (
          <div key={m.id} className={`flex ${out ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${out ? "rounded-tr-sm bg-bubble-out" : "rounded-tl-sm bg-white"}`}>
              {m.kind === "document" && p.url && (
                <a href={p.url} target="_blank" rel="noreferrer" className="mb-1 block rounded-lg bg-white/70 px-2 py-1.5 text-xs font-semibold text-brand underline">
                  📄 {p.filename ?? "Document"}
                </a>
              )}
              <p className="whitespace-pre-line">{m.text}</p>
              {p.buttons?.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.buttons.map((b) => (
                    <span key={b.id} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-brand">{b.title}</span>
                  ))}
                </div>
              ) : null}
              <p className="mt-1 text-right text-[10px] text-slate-500">
                {out && (m.sentBy === "user" ? "Team · " : "Auto · ")}
                {m.createdAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                {out && ` · ${STATUS_LABEL[m.status] ?? m.status}`}
              </p>
              {m.error && <p className="mt-1 text-[11px] font-medium text-red-600">{m.error}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
