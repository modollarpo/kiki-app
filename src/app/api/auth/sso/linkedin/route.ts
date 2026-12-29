export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth";
import { logger, setRequestId, generateRequestId } from "@/lib/logger";
import {
  createState,
  serializeSetCookie,
  GOOGLE_SSO_COOKIE_MAX_AGE,
} from "@/lib/google-sso";

const LINKEDIN_SSO_STATE_COOKIE = "kiki_li_state";

export async function GET(req: Request) {
  setRequestId(generateRequestId());
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  if (!clientId) {
    logger.warn("[Auth] LinkedIn SSO not configured — LINKEDIN_CLIENT_ID missing");
    return jsonError("LinkedIn SSO is not configured", 501);
  }

  const origin = process.env.NEXT_PUBLIC_BASE_URL || new URL(req.url).origin || "http://localhost:3000";
  const redirectUri = process.env.LINKEDIN_SSO_REDIRECT_URI || `${origin}/api/auth/sso/linkedin/callback`;
  const state = createState();

  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "openid profile email");

  const res = NextResponse.redirect(url.toString(), 302);
  const secure = process.env.NODE_ENV === "production";
  res.headers.append(
    "Set-Cookie",
    serializeSetCookie(LINKEDIN_SSO_STATE_COOKIE, state, {
      maxAge: GOOGLE_SSO_COOKIE_MAX_AGE,
      secure,
    })
  );
  return res;
}
