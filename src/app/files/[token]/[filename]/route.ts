import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { documents } from "@/db/schema";
import { readStoredFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public download link for a client document. WhatsApp fetches documents from here, so it
 * needs no login; the long random token in the URL is what keeps other files private.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; filename: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{16,64}$/.test(token)) return new Response("Not found", { status: 404 });
  const doc = await db.query.documents.findFirst({ where: eq(documents.publicToken, token) });
  if (!doc) return new Response("Not found", { status: 404 });
  let data: Buffer;
  try {
    data = await readStoredFile(doc.storageKey);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `inline; filename="${doc.filename.replace(/"/g, "")}"`,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
