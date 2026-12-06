/**
 * FlowReach AI — core data model (MVP foundation).
 * Every business table carries tenantId; access is scoped in src/lib/auth.ts.
 */
import { randomUUID } from "node:crypto";
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey().$defaultFn(() => randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const tenantRef = () =>
  text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" });

export const roleEnum = pgEnum("role", ["owner", "agent"]);
export const waModeEnum = pgEnum("wa_mode", ["mock", "live"]);
export const consentEnum = pgEnum("consent", ["unknown", "implied", "opted_in", "opted_out"]);
export const leadStatusEnum = pgEnum("lead_status", ["active", "handover", "done", "opted_out"]);
export const directionEnum = pgEnum("direction", ["in", "out"]);
export const messageStatusEnum = pgEnum("message_status", ["received", "queued", "sent", "delivered", "read", "failed", "blocked"]);
export const actorEnum = pgEnum("actor", ["system", "ai", "user", "contact"]);

export const tenants = pgTable("tenants", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  industry: text("industry"),
  createdAt: createdAt(),
});

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  isAgencyAdmin: boolean("is_agency_admin").notNull().default(false),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tenantId: tenantRef(),
    role: roleEnum("role").notNull().default("owner"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.tenantId] })],
);

export const waAccounts = pgTable("wa_accounts", {
  id: id(),
  tenantId: tenantRef().unique(),
  mode: waModeEnum("mode").notNull().default("mock"),
  phoneNumberId: text("phone_number_id").notNull().unique(),
  wabaId: text("waba_id"),
  displayPhone: text("display_phone"),
  accessTokenEnc: text("access_token_enc"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    tenantId: tenantRef(),
    waId: text("wa_id").notNull(),
    name: text("name"),
    consent: consentEnum("consent").notNull().default("unknown"),
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("contacts_tenant_wa").on(t.tenantId, t.waId)],
);

export const consentEvents = pgTable(
  "consent_events",
  {
    id: id(),
    tenantId: tenantRef(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    kind: consentEnum("kind").notNull(),
    source: text("source").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("consent_events_contact").on(t.tenantId, t.contactId)],
);

export const funnels = pgTable(
  "funnels",
  {
    id: id(),
    tenantId: tenantRef(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    config: jsonb("config").$type<Record<string, string>>().notNull().default({}),
    liveVersionId: text("live_version_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("funnels_tenant_key").on(t.tenantId, t.key)],
);

/** Published versions are immutable (PUBLISHED_FUNNEL_IMMUTABLE): edits create a new row. */
export const funnelVersions = pgTable(
  "funnel_versions",
  {
    id: id(),
    funnelId: text("funnel_id")
      .notNull()
      .references(() => funnels.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    definition: jsonb("definition").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("funnel_versions_funnel_version").on(t.funnelId, t.version)],
);

export const leads = pgTable(
  "leads",
  {
    id: id(),
    tenantId: tenantRef(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    funnelVersionId: text("funnel_version_id")
      .notNull()
      .references(() => funnelVersions.id),
    stepId: text("step_id").notNull(),
    status: leadStatusEnum("status").notNull().default("active"),
    awaiting: boolean("awaiting").notNull().default(false),
    fields: jsonb("fields").$type<Record<string, string>>().notNull().default({}),
    score: integer("score").notNull().default(0),
    source: text("source"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("leads_tenant_status").on(t.tenantId, t.status), index("leads_contact").on(t.contactId)],
);

export const leadEvents = pgTable(
  "lead_events",
  {
    id: id(),
    tenantId: tenantRef(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    actor: actorEnum("actor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("lead_events_lead").on(t.tenantId, t.leadId)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    tenantId: tenantRef(),
    contactId: text("contact_id")
      .notNull()
      .unique()
      .references(() => contacts.id, { onDelete: "cascade" }),
    humanTakeover: boolean("human_takeover").notNull().default(false),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conversations_tenant_last").on(t.tenantId, t.lastMessageAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    tenantId: tenantRef(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: directionEnum("direction").notNull(),
    kind: text("kind").notNull(),
    text: text("text"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    waMessageId: text("wa_message_id").unique(),
    status: messageStatusEnum("status").notNull(),
    error: text("error"),
    sentBy: actorEnum("sent_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conversation").on(t.tenantId, t.conversationId, t.createdAt)],
);

export const documentCategoryEnum = pgEnum("document_category", [
  "price_list",
  "product_catalogue",
  "marketing_deck",
  "brochure",
  "other",
]);

/** PDFs a client can send on WhatsApp. Served publicly at /files/<publicToken>/<filename>. */
export const documents = pgTable(
  "documents",
  {
    id: id(),
    tenantId: tenantRef(),
    title: text("title").notNull(),
    category: documentCategoryEnum("category").notNull().default("other"),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull().default("application/pdf"),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    publicToken: text("public_token").notNull().unique(),
    uploadedBy: text("uploaded_by"),
    createdAt: createdAt(),
  },
  (t) => [index("documents_tenant").on(t.tenantId)],
);

export const crmWebhooks = pgTable("crm_webhooks", {
  id: id(),
  tenantId: tenantRef().unique(),
  url: text("url").notNull(),
  secretEnc: text("secret_enc"),
  enabled: boolean("enabled").notNull().default(true),
  events: jsonb("events").$type<string[]>().notNull().default(["lead.created", "lead.updated", "lead.handover", "lead.opted_out"]),
  lastStatus: integer("last_status"),
  lastError: text("last_error"),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  tenantId: text("tenant_id"),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  target: text("target"),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

// Relations power db.query.*.findMany({ with: … }).
export const tenantsRelations = relations(tenants, ({ one, many }) => ({
  waAccount: one(waAccounts, { fields: [tenants.id], references: [waAccounts.tenantId] }),
  crmWebhook: one(crmWebhooks, { fields: [tenants.id], references: [crmWebhooks.tenantId] }),
  memberships: many(memberships),
  contacts: many(contacts),
  funnels: many(funnels),
  leads: many(leads),
  documents: many(documents),
}));
export const usersRelations = relations(users, ({ many }) => ({ memberships: many(memberships) }));
export const membershipsRelations = relations(memberships, ({ one }) => ({
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
  tenant: one(tenants, { fields: [memberships.tenantId], references: [tenants.id] }),
}));
export const waAccountsRelations = relations(waAccounts, ({ one }) => ({
  tenant: one(tenants, { fields: [waAccounts.tenantId], references: [tenants.id] }),
}));
export const contactsRelations = relations(contacts, ({ one, many }) => ({
  tenant: one(tenants, { fields: [contacts.tenantId], references: [tenants.id] }),
  conversation: one(conversations, { fields: [contacts.id], references: [conversations.contactId] }),
  leads: many(leads),
}));
export const funnelsRelations = relations(funnels, ({ one, many }) => ({
  tenant: one(tenants, { fields: [funnels.tenantId], references: [tenants.id] }),
  versions: many(funnelVersions),
}));
export const funnelVersionsRelations = relations(funnelVersions, ({ one }) => ({
  funnel: one(funnels, { fields: [funnelVersions.funnelId], references: [funnels.id] }),
}));
export const leadsRelations = relations(leads, ({ one, many }) => ({
  contact: one(contacts, { fields: [leads.contactId], references: [contacts.id] }),
  funnelVersion: one(funnelVersions, { fields: [leads.funnelVersionId], references: [funnelVersions.id] }),
  events: many(leadEvents),
}));
export const leadEventsRelations = relations(leadEvents, ({ one }) => ({
  lead: one(leads, { fields: [leadEvents.leadId], references: [leads.id] }),
}));
export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  contact: one(contacts, { fields: [conversations.contactId], references: [contacts.id] }),
  tenant: one(tenants, { fields: [conversations.tenantId], references: [tenants.id] }),
  messages: many(messages),
}));
export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
}));

export type Tenant = typeof tenants.$inferSelect;
export type User = typeof users.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type WaAccount = typeof waAccounts.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type CrmWebhook = typeof crmWebhooks.$inferSelect;
export const documentsRelations = relations(documents, ({ one }) => ({
  tenant: one(tenants, { fields: [documents.tenantId], references: [tenants.id] }),
}));
export const crmWebhooksRelations = relations(crmWebhooks, ({ one }) => ({
  tenant: one(tenants, { fields: [crmWebhooks.tenantId], references: [tenants.id] }),
}));
