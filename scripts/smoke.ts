/**
 * End-to-end smoke test against a running app (`npm run dev`) and worker (`npm run worker`).
 * Usage: npm run smoke   (needs WA_APP_SECRET and WA_VERIFY_TOKEN in .env, a seeded database)
 */
import { createHmac, randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, pool } from "../src/lib/db";
import { contacts, conversations, funnels, leads, messages, tenants, users, waAccounts } from "../src/db/schema";
import { createDocument } from "../src/services/documents";
import { buildSimulatedPayload } from "../src/whatsapp/webhook";
import { signSession } from "../src/lib/session";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3100";
const SECRET = process.env.WA_APP_SECRET ?? "";
const PHONE = `9199${Date.now().toString().slice(-8)}`;
let failures = 0;

function check(name: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  →  ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(body: unknown, signed = true) {
  const raw = JSON.stringify(body);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signed) headers["x-hub-signature-256"] = "sha256=" + createHmac("sha256", SECRET).update(raw).digest("hex");
  return fetch(`${BASE}/api/webhooks/whatsapp`, { method: "POST", headers, body: raw });
}

async function waitFor<T>(fn: () => Promise<T | undefined | null | false>, ms = 8000): Promise<T | undefined> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await sleep(250);
  }
  return undefined;
}

async function main() {
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.slug, "demo-business") });
  const account = tenant && (await db.query.waAccounts.findFirst({ where: eq(waAccounts.tenantId, tenant.id) }));
  if (!tenant || !account) throw new Error("Seed the database first (npm run db:seed)");
  const pnid = account.phoneNumberId;

  // Make sure the workflow has a library document to send (a tiny valid PDF).
  const funnel = await db.query.funnels.findFirst({ where: eq(funnels.tenantId, tenant.id) });
  if (funnel && !funnel.config.documentIds) {
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
    const doc = await createDocument({ tenantId: tenant.id, title: "Smoke Price List", category: "price_list", data: pdf, uploadedBy: "smoke" });
    await db.update(funnels).set({ config: { ...funnel.config, documentIds: doc.id } }).where(eq(funnels.id, funnel.id));
  }
  const send = (extra: { text?: string; buttonId?: string; buttonTitle?: string }, id = `wamid.smoke.${randomUUID()}`) =>
    post(buildSimulatedPayload({ phoneNumberId: pnid, from: PHONE, name: "Smoke Tester", id, ...extra }));

  // 1. Meta verification handshake.
  const v = await fetch(`${BASE}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${process.env.WA_VERIFY_TOKEN}&hub.challenge=42`);
  check("GET verify handshake echoes the challenge", v.status === 200 && (await v.text()) === "42");
  const bad = await fetch(`${BASE}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42`);
  check("GET verify rejects a wrong token", bad.status === 403);

  // 2. Signature enforcement.
  const unsigned = await post(buildSimulatedPayload({ phoneNumberId: pnid, from: PHONE, text: "hi", id: "wamid.unsigned" }), false);
  check("POST without signature is rejected (401)", unsigned.status === 401);

  // 3. First enquiry → lead + welcome with 3 buttons.
  const firstId = `wamid.smoke.${randomUUID()}`;
  const r = await send({ text: "Hi, I saw your ad" }, firstId);
  check("signed POST accepted", r.status === 200, await r.clone().json().catch(() => r.status));

  const contact = await waitFor(() =>
    db.query.contacts.findFirst({ where: and(eq(contacts.tenantId, tenant.id), eq(contacts.waId, PHONE)) }),
  );
  check("contact created with implied consent", contact?.consent === "implied", contact?.consent);
  const conv = contact && (await db.query.conversations.findFirst({ where: eq(conversations.contactId, contact.id) }));
  const outMsgs = async () =>
    conv ? db.query.messages.findMany({ where: and(eq(messages.conversationId, conv.id), eq(messages.direction, "out")), orderBy: asc(messages.createdAt) }) : [];
  const welcome = await waitFor(async () => (await outMsgs()).find((m) => m.status === "sent"));
  const buttons = (welcome?.payload as { buttons?: unknown[] })?.buttons ?? [];
  check("welcome sent (mock) with 3 buttons", welcome?.status === "sent" && buttons.length === 3, { status: welcome?.status, buttons: buttons.length });
  const lead = await db.query.leads.findFirst({ where: eq(leads.contactId, contact!.id), orderBy: desc(leads.createdAt) });
  check("lead waiting at welcome", lead?.stepId === "welcome" && lead.awaiting, lead && { step: lead.stepId, awaiting: lead.awaiting });

  // 4. Meta retry of the same message id → nothing new (WEBHOOK_IDEMPOTENT).
  const before = (await outMsgs()).length;
  await send({ text: "Hi, I saw your ad" }, firstId);
  await sleep(1500);
  const inbound = await db.query.messages.findMany({ where: and(eq(messages.conversationId, conv!.id), eq(messages.direction, "in")) });
  check("duplicate webhook ignored", inbound.length === 1 && (await outMsgs()).length === before, { inbound: inbound.length });

  // 5. Price list → document → next question.
  await send({ buttonId: "price", buttonTitle: "Send Price List" });
  const doc = await waitFor(async () => (await outMsgs()).find((m) => m.kind === "document" && m.status === "sent"));
  check("library document sent", Boolean(doc));
  const docUrl = (doc?.payload as { url?: string } | undefined)?.url ?? "";
  const file = docUrl ? await fetch(docUrl.replace(/^https?:\/\/[^/]+/, BASE)) : undefined;
  check("document link serves the PDF", file?.status === 200 && file.headers.get("content-type") === "application/pdf", file?.status);

  // 6. Book a call → free-text time → saved, team notified, done.
  await waitFor(async () => (await db.query.leads.findFirst({ where: eq(leads.id, lead!.id) }))?.stepId === "after_price");
  await send({ buttonId: "call", buttonTitle: "Book a Call" });
  await waitFor(async () => (await db.query.leads.findFirst({ where: eq(leads.id, lead!.id) }))?.stepId === "ask_time");
  await send({ text: "Tomorrow 11 AM" });
  const done = await waitFor(async () => {
    const l = await db.query.leads.findFirst({ where: eq(leads.id, lead!.id) });
    return l?.status === "done" ? l : undefined;
  });
  check("call time saved, lead done, score 50", done?.fields.preferred_time === "Tomorrow 11 AM" && done.score === 50, done && { fields: done.fields, score: done.score });

  // 7. Delivery status webhook updates the message, and never downgrades.
  const sentId = welcome?.waMessageId;
  const status = (s: string) => ({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnid }, statuses: [{ id: sentId, status: s }] } }] }],
  });
  await post(status("read"));
  await post(status("delivered"));
  const afterStatus = await db.query.messages.findFirst({ where: eq(messages.id, welcome!.id) });
  check("status read kept after a late 'delivered'", afterStatus?.status === "read", afterStatus?.status);

  // 8. STOP → opted out, one confirmation, then silence (OPT_OUT_IS_FINAL).
  await send({ text: "STOP" });
  const optedOut = await waitFor(async () => {
    const c = await db.query.contacts.findFirst({ where: eq(contacts.id, contact!.id) });
    return c?.consent === "opted_out" ? c : undefined;
  });
  check("STOP opts the contact out", Boolean(optedOut));
  await waitFor(async () => (await outMsgs()).some((m) => (m.text ?? "").includes("unsubscribed") && m.status === "sent"));
  const countAfterStop = (await outMsgs()).length;
  await send({ text: "hello again" });
  await sleep(2000);
  check("no automated reply after opt-out", (await outMsgs()).length === countAfterStop, { before: countAfterStop, after: (await outMsgs()).length });

  // 9. Admin pages render for a signed-in agency admin.
  const admin = await db.query.users.findFirst({ where: eq(users.isAgencyAdmin, true) });
  const cookie = `fr_session=${await signSession(admin!.id)}`;
  for (const path of ["/dashboard", `/t/${tenant.id}/inbox`, `/t/${tenant.id}/leads`, `/t/${tenant.id}/simulator`, `/t/${tenant.id}/settings`]) {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
    const html = await res.text();
    check(`page ${path} renders`, res.status === 200 && html.includes("FlowReach"), res.status);
  }
  const anon = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
  check("signed-out visitor is redirected to /login", anon.status === 307 && (anon.headers.get("location") ?? "").includes("/login"), anon.status);

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll smoke checks passed");
}

main()
  .catch((e) => {
    console.error(e);
    failures++;
  })
  .finally(async () => {
    await pool.end();
    process.exit(failures ? 1 : 0);
  });
