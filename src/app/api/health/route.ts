import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { redis } from "@/lib/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Used by Docker, Vercel, and uptime monitors. */
export async function GET() {
  const inline = env.useInlineQueue();
  const checks: Record<string, "ok" | "down" | "inline"> = inline
    ? { database: "down", queue: "inline" }
    : { database: "down", redis: "down" };

  try {
    await db.execute(sql`select 1`);
    checks.database = "ok";
  } catch {}

  if (!inline) {
    try {
      if ((await redis().ping()) === "PONG") checks.redis = "ok";
    } catch {}
  }

  const ok = checks.database === "ok" && (inline || checks.redis === "ok");
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503 });
}
