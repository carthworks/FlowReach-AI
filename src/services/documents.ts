import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { documents, type Document } from "@/db/schema";
import { env } from "@/lib/env";
import { deleteFile, saveFile } from "@/lib/storage";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Most documents sent in one reply, so customers are not flooded. */
export const MAX_DOCS_PER_REPLY = 5;

export const CATEGORY_ORDER: Document["category"][] = ["price_list", "product_catalogue", "marketing_deck", "brochure", "other"];

export const CATEGORY_LABEL: Record<Document["category"], string> = {
  price_list: "Price list",
  product_catalogue: "Product catalogue",
  marketing_deck: "Marketing deck",
  brochure: "Brochure",
  other: "Other",
};

/** Turns a title into a safe, readable file name, e.g. "Product Catalogue 2027.pdf". */
export function safeFilename(title: string): string {
  const base = title.replace(/[^\p{L}\p{N} ._-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Document";
  return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
}

export function isPdf(data: Buffer): boolean {
  return data.subarray(0, 5).toString("latin1") === "%PDF-";
}

export function publicUrl(doc: Pick<Document, "publicToken" | "filename">): string {
  return `${env.appUrl()}/files/${doc.publicToken}/${encodeURIComponent(doc.filename)}`;
}

export async function createDocument(input: {
  tenantId: string;
  title: string;
  category: Document["category"];
  data: Buffer;
  uploadedBy: string;
}): Promise<Document> {
  if (input.data.length === 0) throw new Error("The file is empty.");
  if (input.data.length > MAX_PDF_BYTES) throw new Error("PDFs must be 10 MB or smaller.");
  if (!isPdf(input.data)) throw new Error("Only PDF files can be uploaded.");
  const id = randomUUID();
  const storageKey = `${input.tenantId}/${id}.pdf`;
  await saveFile(storageKey, input.data);
  const [doc] = await db
    .insert(documents)
    .values({
      id,
      tenantId: input.tenantId,
      title: input.title.trim().slice(0, 120),
      category: input.category,
      filename: safeFilename(input.title),
      sizeBytes: input.data.length,
      storageKey,
      publicToken: randomBytes(18).toString("base64url"),
      uploadedBy: input.uploadedBy,
    })
    .returning();
  return doc;
}

export async function removeDocument(tenantId: string, documentId: string): Promise<Document | undefined> {
  const [doc] = await db
    .delete(documents)
    .where(and(eq(documents.id, documentId), eq(documents.tenantId, tenantId)))
    .returning();
  if (doc) await deleteFile(doc.storageKey);
  return doc;
}

/** The documents a workflow sends, in the order chosen in Settings (config.documentIds). */
export async function documentsForConfig(tenantId: string, config: Record<string, string>) {
  const ids = (config.documentIds ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length === 0) return [];
  const rows = await db.query.documents.findMany({
    where: and(eq(documents.tenantId, tenantId), inArray(documents.id, ids)),
  });
  const byId = new Map(rows.map((d) => [d.id, d]));
  return ids
    .map((id) => byId.get(id))
    .filter((d): d is Document => Boolean(d))
    .map((d) => ({ url: publicUrl(d), filename: d.filename, caption: d.title }));
}
