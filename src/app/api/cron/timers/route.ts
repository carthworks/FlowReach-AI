import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { processDueInlineTimers } from "@/services/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Vercel Cron endpoint for follow-up nudges in serverless (inline queue) mode.
 * Secured via CRON_SECRET (automatically sent by Vercel Cron as Bearer token).
 */
export async function GET(req: NextRequest) {
  const secret = env.cronSecret();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  const processed = await processDueInlineTimers();
  return NextResponse.json({ ok: true, processed });
}
