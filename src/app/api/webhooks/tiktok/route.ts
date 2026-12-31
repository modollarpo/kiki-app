export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { handleWebhook } from "@/lib/webhooks";

export async function GET(req: NextRequest) {
  const challenge = req.nextUrl.searchParams.get("challenge");
  if (challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.json({ error: "Missing challenge" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  return handleWebhook(req, "tiktok");
}
