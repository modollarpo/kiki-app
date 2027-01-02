export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { verifyMetaSignedRequest } from "@/lib/meta-signed-request";
import { handleThreadsPrivacyCallback } from "@/lib/threads-privacy";
import { logger } from "@/lib/logger";

function threadsAppSecret(): string {
  return process.env.THREADS_APP_SECRET || process.env.META_APP_SECRET || "";
}

// Meta/Threads calls this when a user removes the app from their account.
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const signedRequest = String(form.get("signed_request") || "");
    const payload = verifyMetaSignedRequest(signedRequest, threadsAppSecret());

    if (!payload) {
      logger.warn("[Threads Deauthorize] invalid signed_request");
      return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
    }

    const result = await handleThreadsPrivacyCallback(payload, { mode: "deauthorize" });
    return NextResponse.json({ success: true, revoked: result.revoked });
  } catch (error) {
    logger.error("[Threads Deauthorize] handler failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    // Meta retries non-2xx; returning 500 lets it redeliver transient failures.
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

// Lightweight liveness/check for portal verification and manual checks.
export async function GET() {
  return NextResponse.json({ ok: true, service: "threads-deauthorize" });
}
