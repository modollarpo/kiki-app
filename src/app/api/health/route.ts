import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbStatus: "ok" | "error" = "ok";
  try {
    const db = await getDb();
    await db.prepare("SELECT 1 as ok").get();
  } catch {
    dbStatus = "error";
  }

  const healthy = dbStatus === "ok";
  return NextResponse.json(
    {
      ok: healthy,
      status: healthy ? "healthy" : "degraded",
      db: dbStatus,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || "1.0.0",
    },
    { status: healthy ? 200 : 503 }
  );
}
