export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { handleWebhook } from "@/lib/webhooks";

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const verifyToken = req.nextUrl.searchParams.get("hub.verify_token");

  if (mode === "subscribe" && challenge) {
    const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN;
    if (expectedToken && verifyToken !== expectedToken) {
      return NextResponse.json({ error: "Invalid verify token" }, { status: 403 });
    }
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json({ error: "Missing verification parameters" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  return handleWebhook(req, "meta");
}
