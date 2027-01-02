// ============================================================
// Keekii Platform — Threads (Meta) Connector
// OAuth 2.0 for the Threads API (threads.net / graph.threads.net).
//
// Threads is an organic social surface, NOT an ads/CAPI platform:
// campaign + conversion methods return explicit unsupported results so the
// platform-agnostic sync/fan-out loops can safely include this connector
// without throwing or fabricating ad data.
// ============================================================

import crypto from "crypto";
import { getDb } from "../db";
import { BaseConnector } from "./base";
import {
  type PlatformConfig,
  type OAuthTokens,
  type PlatformCampaign,
  type PlatformCampaignMetrics,
  type ConversionEvent,
  type ConversionDeliveryResult,
  type PlatformApiResponse,
  type AccountInfo,
  type IPlatformConnector,
} from "./types";

const THREADS_AUTH_URL = "https://threads.net/oauth/authorize";
const THREADS_TOKEN_URL = "https://graph.threads.net/oauth/access_token";
const THREADS_LONG_LIVED_URL = "https://graph.threads.net/access_token";
const THREADS_REFRESH_URL = "https://graph.threads.net/refresh_access_token";
const THREADS_GRAPH = "https://graph.threads.net/v1.0";

// Threads API scopes are managed on the Threads use case inside the same
// Meta Developer App. Adjust here if the app requests a narrower set.
const DEFAULT_SCOPES = [
  "threads_basic",
  "threads_content_publish",
  "threads_manage_insights",
  "threads_read_replies",
  "threads_manage_replies",
];

const THREADS_CONFIG: PlatformConfig = {
  id: "threads",
  name: "Threads",
  apiVersion: "v1.0",
  apiBaseUrl: THREADS_GRAPH,
  oauth: {
    clientId: process.env.THREADS_APP_ID || "",
    clientSecret: process.env.THREADS_APP_SECRET || "",
    redirectUri:
      process.env.THREADS_REDIRECT_URI ||
      "http://localhost:3000/api/auth/callback/threads",
    scopes: (process.env.THREADS_SCOPES || "").split(",").map((s) => s.trim()).filter(Boolean).length
      ? (process.env.THREADS_SCOPES || "").split(",").map((s) => s.trim()).filter(Boolean)
      : DEFAULT_SCOPES,
    authUrl: THREADS_AUTH_URL,
    tokenUrl: THREADS_TOKEN_URL,
  },
  rateLimits: {
    requestsPerSecond: 20,
    requestsPerHour: 1000,
  },
  supportsCAPI: false,
  supportsOAuth: true,
  supportsConversionValue: false,
  conversionEvents: [],
};

interface ThreadsTokenResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  user_id?: string | number;
  error?: { message?: string; code?: number };
}

interface ThreadsProfile {
  id?: string;
  username?: string;
  name?: string;
}

function latency(start: number): number {
  return Date.now() - start;
}

export class ThreadsConnector extends BaseConnector implements IPlatformConnector {
  constructor() {
    super(THREADS_CONFIG);
  }

  private requireCredentials(): void {
    if (!this.config.oauth.clientId || !this.config.oauth.clientSecret) {
      throw new Error(
        "Threads OAuth is not configured: set THREADS_APP_ID and THREADS_APP_SECRET (and register the redirect URI)."
      );
    }
  }

  // ── OAuth ──────────────────────────────────────────────

  async generateOAuthUrl(
    tenantId: string
  ): Promise<{ url: string; state: string; codeVerifier: string }> {
    this.requireCredentials();

    const state = crypto.randomBytes(32).toString("hex");
    // The Threads confidential authorization-code flow authenticates with
    // client_secret at token exchange; we still persist a verifier for
    // parity with the oauth_states schema / PKCE-capable Meta flow.
    const codeVerifier = this.generateCodeVerifier();

    const db = await getDb();
    await db
      .prepare(
        `
      INSERT OR REPLACE INTO oauth_states (state, tenant_id, platform, code_verifier, created_at, expires_at)
      VALUES (?, ?, 'threads', ?, datetime('now'), datetime('now', '+10 minutes'))
    `
      )
      .run(state, tenantId, codeVerifier);

    const params = new URLSearchParams({
      client_id: this.config.oauth.clientId,
      redirect_uri: this.config.oauth.redirectUri,
      response_type: "code",
      scope: this.config.oauth.scopes.join(","),
      state,
    });

    return { url: `${THREADS_AUTH_URL}?${params.toString()}`, state, codeVerifier };
  }

  async handleCallback(
    code: string,
    _state: string,
    _codeVerifier?: string
  ): Promise<OAuthTokens> {
    this.requireCredentials();

    // 1. Authorization code → short-lived user token (form-encoded POST).
    const tokenRes = await fetch(THREADS_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.config.oauth.clientId,
        client_secret: this.config.oauth.clientSecret,
        grant_type: "authorization_code",
        redirect_uri: this.config.oauth.redirectUri,
        code,
      }),
      signal: AbortSignal.timeout(20000),
    });

    const tokenData = (await tokenRes.json()) as ThreadsTokenResponse;
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(`Threads OAuth token exchange failed: ${tokenData.error?.message || tokenRes.status}`);
    }

    // 2. Short-lived (~1h) → long-lived (~60 day) token. Non-fatal if the
    // exchange is rejected; callers can still use the short token and refresh.
    let accessToken = tokenData.access_token;
    let expiresInSec = tokenData.expires_in;
    try {
      const longRes = await fetch(
        `${THREADS_LONG_LIVED_URL}?${new URLSearchParams({
          grant_type: "th_exchange_token",
          client_secret: this.config.oauth.clientSecret,
          access_token: tokenData.access_token,
        }).toString()}`,
        { signal: AbortSignal.timeout(20000) }
      );
      if (longRes.ok) {
        const longData = (await longRes.json()) as ThreadsTokenResponse;
        if (longData.access_token) {
          accessToken = longData.access_token;
          expiresInSec = longData.expires_in ?? 60 * 24 * 60 * 60;
        }
      }
    } catch {
      // Keep the short-lived token.
    }

    return {
      accessToken,
      // Threads has no separate refresh token; the long-lived token itself is
      // refreshed via refresh_access_token.
      refreshToken: accessToken,
      expiresAt: expiresInSec
        ? Date.now() + expiresInSec * 1000
        : Date.now() + 60 * 24 * 60 * 60 * 1000,
      tokenType: tokenData.token_type || "bearer",
      scope: this.config.oauth.scopes,
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    const res = await fetch(
      `${THREADS_REFRESH_URL}?${new URLSearchParams({
        grant_type: "th_refresh_token",
        access_token: refreshToken,
      }).toString()}`,
      { signal: AbortSignal.timeout(20000) }
    );
    const data = (await res.json()) as ThreadsTokenResponse;
    if (!res.ok || !data.access_token) {
      throw new Error(`Threads token refresh failed: ${data.error?.message || res.status}`);
    }
    const expiresInSec = data.expires_in ?? 60 * 24 * 60 * 60;
    return {
      accessToken: data.access_token,
      refreshToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
      tokenType: data.token_type || "bearer",
      scope: this.config.oauth.scopes,
    };
  }

  async validateToken(accessToken: string): Promise<boolean> {
    const me = await this.graphGet<ThreadsProfile>("me", accessToken, "id,username");
    return me.success === true && Boolean(me.data?.id || me.data?.username);
  }

  // ── Account ───────────────────────────────────────────

  async getAccountInfo(accessToken: string): Promise<PlatformApiResponse<AccountInfo>> {
    const me = await this.graphGet<ThreadsProfile>("me", accessToken, "id,username,name");
    if (!me.success || !me.data) {
      return {
        success: false,
        error: me.error || "Failed to load Threads profile",
        httpStatus: me.httpStatus,
        latencyMs: me.latencyMs,
      };
    }
    const username = me.data.username || "";
    return {
      success: true,
      httpStatus: 200,
      latencyMs: me.latencyMs,
      data: {
        id: me.data.id || username,
        name: me.data.name || username || "Threads user",
        config: { username, platformUserId: me.data.id || "" },
      },
    };
  }

  // ── Ads / campaigns — unsupported on Threads ──────────

  async listCampaigns(
    _accessToken: string,
    _accountId: string
  ): Promise<PlatformApiResponse<PlatformCampaign[]>> {
    // Organic social account: no ad campaigns. Returning an empty set keeps
    // platform-sync / metrics collectors healthy.
    return { success: true, data: [], latencyMs: 0 };
  }

  async getCampaign(
    _accessToken: string,
    campaignId: string
  ): Promise<PlatformApiResponse<PlatformCampaign>> {
    return {
      success: false,
      httpStatus: 501,
      latencyMs: 0,
      error: `Threads does not expose ad campaigns (requested ${campaignId}).`,
    };
  }

  async getCampaignMetrics(
    _accessToken: string,
    campaignId: string,
    _dateRange: { start: string; end: string }
  ): Promise<PlatformApiResponse<PlatformCampaignMetrics>> {
    return {
      success: false,
      httpStatus: 501,
      latencyMs: 0,
      error: `Threads does not provide ad campaign metrics (requested ${campaignId}).`,
    };
  }

  // ── CAPI — unsupported on Threads ──────────────────────

  async sendConversion(
    _accessToken: string,
    _event: ConversionEvent
  ): Promise<ConversionDeliveryResult> {
    return {
      platform: "threads",
      success: false,
      latencyMs: 0,
      error: "Threads is an organic social platform and does not support the Conversions API.",
    };
  }

  // ── Internal HTTP ──────────────────────────────────────

  private async graphGet<T>(
    path: string,
    accessToken: string,
    fields?: string
  ): Promise<PlatformApiResponse<T>> {
    const start = Date.now();
    const url = new URL(`${THREADS_GRAPH}/${path.replace(/^\//, "")}`);
    url.searchParams.set("access_token", accessToken);
    if (fields) url.searchParams.set("fields", fields);

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      const json = (await res.json()) as T & { error?: { message?: string } };
      if (!res.ok || json.error) {
        return {
          success: false,
          error: json.error?.message || `Threads API ${res.status}`,
          httpStatus: res.status,
          latencyMs: latency(start),
        };
      }
      return { success: true, data: json as T, httpStatus: res.status, latencyMs: latency(start) };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        latencyMs: latency(start),
      };
    }
  }
}

export const threadsConnector = new ThreadsConnector();
