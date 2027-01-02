export const dynamic = "force-dynamic";

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyMetaSignedRequest } from "@/lib/meta-signed-request";
import { handleThreadsPrivacyCallback } from "@/lib/threads-privacy";
import { logger } from "@/lib/logger";
import { canonicalAppOrigin } from "@/lib/oauth-redirect";

function threadsAppSecret(): string {
  return process.env.THREADS_APP_SECRET || process.env.META_APP_SECRET || "";
}

// Meta/Threads calls this when a user requests deletion of their data.
// Meta requires an immediate JSON acknowledgement containing a user-facing
// status `url` and a unique `confirmation_code`.
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const signedRequest = String(form.get("signed_request") || "");
    const payload = verifyMetaSignedRequest(signedRequest, threadsAppSecret());

    if (!payload) {
      logger.warn("[Threads DataDeletion] invalid signed_request");
      return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
    }

    const confirmationCode = `thdel_${crypto.randomBytes(12).toString("hex")}`;
    await handleThreadsPrivacyCallback(payload, { mode: "delete", deletionCode: confirmationCode });

    const statusUrl = `${canonicalAppOrigin(req)}/data-deletion?code=${encodeURIComponent(confirmationCode)}`;

    // Field names are mandated by Meta's Data Deletion callback contract.
    return NextResponse.json({ url: statusUrl, confirmation_code: confirmationCode });
  } catch (error) {
    logger.error("[Threads DataDeletion] handler failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "deletion_request_failed" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  return NextResponse.json({
    ok: true,
    service: "threads-data-deletion",
    ...(code ? { confirmation_code: code } : {}),
  });
}
