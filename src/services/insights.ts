/**
 * Dashboard insights across the clients a user can see. All numbers are computed live
 * from the database (and the queues, for worker health). Days follow India time.
 */
import { and, count, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { consentEvents, contacts, conversations, leads, messages, tenants } from "@/db/schema";
import { QUEUE, queue } from "@/lib/queue";
import { env } from "@/lib/env";

const TZ = process.env.APP_TIMEZONE ?? "Asia/Kolkata";
const DAY = 24 * 60 * 60 * 1000;

export interface Insights {
  leads7: number;
  leadsPrev7: number;
  needsReply: number;
  calls7: number;
  medianReplySeconds: number | null;
  repliedConversations: number;
  optOuts7: number;
  leadsByDay: { day: string; n: number }[];
  statusNow: Record<"active" | "handover" | "done" | "opted_out", number>;
  delivery7: Record<"queued" | "sent" | "delivered" | "read" | "blocked" | "failed", number>;
  attention: { leadId: string; tenantId: string; tenantName: string; contact: string; conversationId: string | null; since: Date }[];
  problems24: { reason: string; n: number }[];
  perTenant: Map<string, { leads7: number; needsReply: number; lastActivity: Date | null }>;
  worker: { running: boolean | null; waiting: number; failed: number };
}

const EMPTY_STATUS = { active: 0, handover: 0, done: 0, opted_out: 0 };
const EMPTY_DELIVERY = { queued: 0, sent: 0, delivered: 0, read: 0, blocked: 0, failed: 0 };

export async function getInsights(tenantIds: string[]): Promise<Insights> {
  const now = new Date();
  const since7 = new Date(now.getTime() - 7 * DAY);
  const since14 = new Date(now.getTime() - 14 * DAY);
  const since24h = new Date(now.getTime() - DAY);
  const worker = await workerHealth();

  if (tenantIds.length === 0) {
    return {
      leads7: 0, leadsPrev7: 0, needsReply: 0, calls7: 0, medianReplySeconds: null, repliedConversations: 0, optOuts7: 0,
      leadsByDay: [], statusNow: { ...EMPTY_STATUS }, delivery7: { ...EMPTY_DELIVERY }, attention: [], problems24: [],
      perTenant: new Map(), worker,
    };
  }
  const inScope = inArray(leads.tenantId, tenantIds);

  const [leadWindow] = await db
    .select({
      leads7: sql<number>`count(*) filter (where ${leads.createdAt} >= ${since7})`.mapWith(Number),
      leadsPrev7: sql<number>`count(*) filter (where ${leads.createdAt} < ${since7})`.mapWith(Number),
      calls7: sql<number>`count(*) filter (where ${leads.createdAt} >= ${since7} and ${leads.fields} ? 'preferred_time')`.mapWith(Number),
    })
    .from(leads)
    .where(and(inScope, gte(leads.createdAt, since14)));

  const statusRows = await db.select({ status: leads.status, n: count() }).from(leads).where(inScope).groupBy(leads.status);
  const statusNow = { ...EMPTY_STATUS };
  for (const r of statusRows) statusNow[r.status] = r.n;

  // Automatic first reply: time from a conversation's first inbound message to the first outbound one.
  const replyRes = await db.execute<{ median_s: number | null; n: number }>(sql`
    with firsts as (
      select ${messages.conversationId} as cid, min(${messages.createdAt}) as fin
      from ${messages}
      where ${inArray(messages.tenantId, tenantIds)} and ${messages.direction} = 'in'
      group by ${messages.conversationId}
      having min(${messages.createdAt}) >= ${since7.toISOString()}
    )
    select percentile_cont(0.5) within group (order by extract(epoch from r.fout - f.fin)) as median_s,
           count(*)::int as n
    from firsts f
    join lateral (
      select min(m2.created_at) as fout from messages m2
      where m2.conversation_id = f.cid and m2.direction = 'out' and m2.created_at >= f.fin
    ) r on r.fout is not null
  `);
  const reply = replyRes.rows[0];

  const [optOutRow] = await db
    .select({ n: count() })
    .from(consentEvents)
    .where(and(inArray(consentEvents.tenantId, tenantIds), eq(consentEvents.kind, "opted_out"), gte(consentEvents.createdAt, since7)));

  const dayRes = await db.execute<{ day: string; n: number }>(sql`
    select to_char(d, 'YYYY-MM-DD') as day, count(${leads.id})::int as n
    from generate_series(
      date_trunc('day', now() at time zone ${TZ}) - interval '13 days',
      date_trunc('day', now() at time zone ${TZ}),
      interval '1 day'
    ) d
    left join ${leads}
      on (${leads.createdAt} at time zone ${TZ})::date = d::date and ${inScope}
    group by d order by d
  `);

  const deliveryRows = await db
    .select({ status: messages.status, n: count() })
    .from(messages)
    .where(and(inArray(messages.tenantId, tenantIds), eq(messages.direction, "out"), gte(messages.createdAt, since7)))
    .groupBy(messages.status);
  const delivery7 = { ...EMPTY_DELIVERY };
  for (const r of deliveryRows) if (r.status in delivery7) delivery7[r.status as keyof typeof delivery7] = r.n;

  const attentionRows = await db
    .select({
      leadId: leads.id,
      tenantId: leads.tenantId,
      tenantName: tenants.name,
      contactName: contacts.name,
      waId: contacts.waId,
      conversationId: conversations.id,
      since: leads.updatedAt,
    })
    .from(leads)
    .innerJoin(tenants, eq(tenants.id, leads.tenantId))
    .innerJoin(contacts, eq(contacts.id, leads.contactId))
    .leftJoin(conversations, eq(conversations.contactId, leads.contactId))
    .where(and(inScope, eq(leads.status, "handover")))
    .orderBy(leads.updatedAt)
    .limit(5);

  const problems24 = await db
    .select({ reason: sql<string>`coalesce(split_part(${messages.error}, ':', 1), 'Unknown')`, n: count() })
    .from(messages)
    .where(
      and(
        inArray(messages.tenantId, tenantIds),
        inArray(messages.status, ["blocked", "failed"]),
        gte(messages.createdAt, since24h),
        isNotNull(messages.error),
      ),
    )
    .groupBy(sql`1`)
    .orderBy(desc(count()))
    .limit(4);

  const perTenantRows = await db
    .select({
      tenantId: leads.tenantId,
      leads7: sql<number>`count(*) filter (where ${leads.createdAt} >= ${since7})`.mapWith(Number),
      needsReply: sql<number>`count(*) filter (where ${leads.status} = 'handover')`.mapWith(Number),
    })
    .from(leads)
    .where(inScope)
    .groupBy(leads.tenantId);
  const activityRows = await db
    .select({ tenantId: conversations.tenantId, last: sql<Date | null>`max(${conversations.lastMessageAt})` })
    .from(conversations)
    .where(inArray(conversations.tenantId, tenantIds))
    .groupBy(conversations.tenantId);
  const lastBy = new Map(activityRows.map((r) => [r.tenantId, r.last ? new Date(r.last) : null]));
  const perTenant = new Map<string, { leads7: number; needsReply: number; lastActivity: Date | null }>();
  for (const id of tenantIds) perTenant.set(id, { leads7: 0, needsReply: 0, lastActivity: lastBy.get(id) ?? null });
  for (const r of perTenantRows) perTenant.set(r.tenantId, { leads7: r.leads7, needsReply: r.needsReply, lastActivity: lastBy.get(r.tenantId) ?? null });

  return {
    leads7: leadWindow?.leads7 ?? 0,
    leadsPrev7: leadWindow?.leadsPrev7 ?? 0,
    needsReply: statusNow.handover,
    calls7: leadWindow?.calls7 ?? 0,
    medianReplySeconds: reply?.median_s == null ? null : Number(reply.median_s),
    repliedConversations: reply?.n ?? 0,
    optOuts7: optOutRow?.n ?? 0,
    leadsByDay: dayRes.rows.map((r) => ({ day: r.day, n: Number(r.n) })),
    statusNow,
    delivery7,
    attention: attentionRows.map((r) => ({
      leadId: r.leadId,
      tenantId: r.tenantId,
      tenantName: r.tenantName,
      contact: r.contactName || `+${r.waId}`,
      conversationId: r.conversationId,
      since: r.since,
    })),
    problems24: problems24.map((p) => ({ reason: p.reason || "Unknown", n: p.n })),
    perTenant,
    worker,
  };
}

/** Is a worker connected, and are messages piling up? Never throws: Redis down → unknown. */
async function workerHealth(): Promise<Insights["worker"]> {
  if (env.useInlineQueue()) {
    return { running: true, waiting: 0, failed: 0 };
  }
  try {
    const q = queue(QUEUE.outbound);
    const [workers, counts, inbound] = await Promise.all([
      q.getWorkersCount(),
      q.getJobCounts("waiting", "failed"),
      queue(QUEUE.inbound).getJobCounts("waiting"),
    ]);
    return { running: workers > 0, waiting: (counts.waiting ?? 0) + (inbound.waiting ?? 0), failed: counts.failed ?? 0 };
  } catch {
    return { running: null, waiting: 0, failed: 0 };
  }
}
