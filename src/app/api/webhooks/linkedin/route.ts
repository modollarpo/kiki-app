export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { handleWebhook } from "@/lib/webhooks";

function linkedinChallengeResponse(challengeCode: string, clientSecret: string): string {
  // LinkedIn validation: hex(HMACSHA256(challengeCode, clientSecret))
  return crypto.createHmac("sha256", clientSecret).update(challengeCode).digest("hex");
}

export async function GET(req: NextRequest) {
  const challengeCode = req.nextUrl.searchParams.get("challengeCode");
  if (!challengeCode) {
    return NextResponse.json({ error: "Missing challengeCode" }, { status: 400 });
  }

  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET || process.env.LINKEDIN_WEBHOOK_SECRET;
  if (!clientSecret) {
    return NextResponse.json({ error: "LinkedIn client secret not configured" }, { status: 500 });
  }

  return NextResponse.json({
    challengeCode,
    challengeResponse: linkedinChallengeResponse(challengeCode, clientSecret),
  });
}

export async function POST(req: NextRequest) {
  return handleWebhook(req, "linkedin");
}
