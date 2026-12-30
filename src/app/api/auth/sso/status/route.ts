export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";

function configured(...keys: string[]) {
  return keys.some((key) => Boolean(process.env[key]));
}

export async function GET() {
  return NextResponse.json({
    google:
      configured("GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_CLIENT_ID") &&
      configured("GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"),
    linkedin: Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
  });
}
