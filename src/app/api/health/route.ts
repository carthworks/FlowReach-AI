import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { redis } from "@/lib/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Used by Docker and uptime monitors: 200 only when the database and Redis answer. */
export async function GET() {
  const checks: Record<string, "ok" | "down"> = { database: "down", redis: "down" };
  try {
    await db.execute(sql`select 1`);
    checks.database = "ok";
  } catch {}
  try {
    if ((await redis().ping()) === "PONG") checks.redis = "ok";
  } catch {}
  const ok = Object.values(checks).every((v) => v === "ok");
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503 });
}
