import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { verifyMetaSignature } from "@/lib/crypto";
import { handleWebhookBody } from "@/services/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Meta's one-time verification handshake when you register the webhook URL. */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === env.waVerifyToken() && env.waVerifyToken()) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Incoming messages and delivery statuses. Must answer 200 quickly; work is queued. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signed = verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), env.waAppSecret());
  if (!signed && !env.allowUnsignedWebhooks()) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }
  const result = await handleWebhookBody(body);
  return NextResponse.json({ ok: true, ...result });
}
