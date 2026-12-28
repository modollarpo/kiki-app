export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getDb, genId } from "@/lib/db";
import { createSession, jsonError } from "@/lib/auth";
import { logger, setRequestId, generateRequestId } from "@/lib/logger";
import {
  getCookieValue,
  safeEqual,
  clearSetCookie,
} from "@/lib/google-sso";

const LINKEDIN_SSO_STATE_COOKIE = "kiki_li_state";

interface LinkedInUserInfo {
  sub?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  email_verified?: boolean;
}

export async function GET(req: Request) {
  setRequestId(generateRequestId());
  try {
    const reqUrl = new URL(req.url);
    const { searchParams } = reqUrl;
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    if (error) return jsonError(`LinkedIn SSO error: ${error}`, 400);
    if (!code || !state) return jsonError("Missing authorization code or state", 400);

    const cookieHeader = req.headers.get("cookie");
    const expectedState = getCookieValue(cookieHeader, LINKEDIN_SSO_STATE_COOKIE);
    if (!expectedState || !safeEqual(state, expectedState)) {
      return jsonError("Invalid OAuth state", 400);
    }

    const clientId = process.env.LINKEDIN_CLIENT_ID;
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
    if (!clientId || !clientSecret) return jsonError("LinkedIn SSO not configured", 501);

    const origin = process.env.NEXT_PUBLIC_BASE_URL || reqUrl.origin || "http://localhost:3000";
    const redirectUri = process.env.LINKEDIN_SSO_REDIRECT_URI || `${origin}/api/auth/sso/linkedin/callback`;

    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    if (!tokenRes.ok) return jsonError("Failed to exchange authorization code", 400);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) return jsonError("Missing access token", 400);

    const profileRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) return jsonError("Failed to fetch user profile", 400);
    const profile = (await profileRes.json()) as LinkedInUserInfo;

    if (!profile.email || profile.email_verified !== true) {
      logger.warn("[Auth] LinkedIn SSO rejected: unverified or missing email");
      return jsonError("LinkedIn account email is not verified", 403);
    }

    const db = await getDb();
    const email = profile.email.trim().toLowerCase();
    let user = await db.prepare("SELECT * FROM users WHERE LOWER(email) = ?").get<Record<string, unknown>>(email);

    if (!user) {
      const userId = genId("usr");
      const tenantId = genId("tnt");
      const fullName = profile.name || [profile.given_name, profile.family_name].filter(Boolean).join(" ") || email.split("@")[0];
      const tenantName = `${fullName}'s Organization`;
      const initials = fullName.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2) || "U";
      const trialEndsAt = new Date(Date.now() + 14 * 86400000).toISOString();

      await (await db.prepare(`
        INSERT INTO users (id, email, name, password, role, tenant_id, tenant_name, plan, avatar_initials, trial_ends_at, last_login_at)
        VALUES (?, ?, ?, '', 'advertiser', ?, ?, 'growth', ?, ?, CURRENT_TIMESTAMP)
      `)).run(userId, email, fullName, tenantId, tenantName, initials, trialEndsAt);

      await (await db.prepare(`
        INSERT INTO wallets (id, tenant_id, balance, currency) VALUES (?, ?, 0, 'USD')
      `)).run(genId("wlt"), tenantId);

      user = {
        id: userId,
        email,
        name: fullName,
        role: "advertiser",
        tenant_id: tenantId,
        tenant_name: tenantName,
        plan: "growth",
        avatar_initials: initials,
      };
    } else {
      await (await db.prepare("UPDATE users SET last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?")).run(String(user.id));
    }

    const sessionToken = createSession({
      id: user.id as string,
      email: user.email as string,
      name: user.name as string,
      role: user.role as string,
      tenantId: user.tenant_id as string,
      tenantName: user.tenant_name as string,
      plan: user.plan as string,
      avatarInitials: user.avatar_initials as string,
    });

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || reqUrl.origin || "http://localhost:3000";
    // Token travels in the URL fragment: fragments are never sent to the server,
    // so they stay out of access logs and Referer headers.
    const res = NextResponse.redirect(`${baseUrl}/auth/sso-complete#token=${encodeURIComponent(sessionToken)}`, 302);
    res.headers.append("Set-Cookie", clearSetCookie(LINKEDIN_SSO_STATE_COOKIE));
    return res;
  } catch (e) {
    logger.error("LinkedIn SSO callback failed", { message: e instanceof Error ? e.message : String(e) });
    return jsonError("SSO authentication failed", 500);
  }
}
