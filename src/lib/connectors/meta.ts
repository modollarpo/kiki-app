// ============================================================
// KIKI Agent Platform — Meta (Facebook/Instagram) Connector
// OAuth 2.0, Campaign Management, Conversions API (CAPI)
// ============================================================

import crypto from "crypto";
import { getDb } from "../db";
import {
  BaseConnector,
  encryptToken,
  decryptToken,
} from "./base";
import {
  type PlatformConfig,
  type PlatformId,
  type OAuthTokens,
  type PlatformCampaign,
  type PlatformCampaignMetrics,
  type AdSet,
  type ConversionEvent,
  type ConversionDeliveryResult,
  type ConversionUserData,
  type PlatformApiResponse,
  type AccountInfo,
  type PlatformWebhook,
  type AdCreative,
  type AdCreativeParams,
  type AdCreativeUpdate,
  type CampaignCreateParams,
  type AdSetCreateParams,
  type AdCreateParams,
  type MetaInsightsRequest,
  type MetaInsightsResult,
  type MetaInsightsTask,
  type ProductCatalog,
  type ProductSet,
  type Product,
  type ProductCatalogParams,
  type ProductSetParams,
  type ProductParams,
  type Dataset,
  type DatasetParams,
  type DatasetUser,
  type MetaAd,
  type MetaAdImage,
  type MetaAdVideo,
  type MetaInsightsReportStatus,
} from "./types";

interface MetaWebhookBody {
  id?: string | number;
  time?: number;
  entry?: Array<{ changes?: Array<{ field?: string }> }>;
  [key: string]: unknown;
}

// ── Meta Configuration ─────────────────────────────────────

const META_CONFIG: PlatformConfig = {
  id: "meta",
  name: "Meta (Facebook/Instagram)",
  apiVersion: "v19.0",
  apiBaseUrl: "https://graph.facebook.com/v19.0",
  oauth: {
    clientId: process.env.META_APP_ID || "",
    clientSecret: process.env.META_APP_SECRET || "",
    redirectUri: process.env.META_REDIRECT_URI || "http://localhost:3000/api/auth/callback/meta",
    scopes: ["ads_management", "business_management", "pages_read_engagement"],
    authUrl: "https://www.facebook.com/v19.0/dialog/oauth",
    tokenUrl: "https://graph.facebook.com/v19.0/oauth/access_token",
  },
  rateLimits: {
    requestsPerSecond: 20,
    requestsPerHour: 200,
    dailySpendLimit: 50000,
  },
  supportsCAPI: true,
  supportsOAuth: true,
  supportsConversionValue: true,
  conversionEvents: [
    "Purchase", "AddToCart", "InitiateCheckout", "AddPaymentInfo",
    "ViewContent", "Lead", "CompleteRegistration", "Search",
    "Subscribe", "StartTrial", "AchieveLevel", "PurchaseFailed",
  ],
};

// ── Meta Connector ─────────────────────────────────────────

export class MetaConnector extends BaseConnector {
  constructor() {
    super(META_CONFIG);
  }

  // ── OAuth ──────────────────────────────────────────────

  async generateOAuthUrl(tenantId: string): Promise<{ url: string; state: string; codeVerifier: string }> {
    const state = crypto.randomBytes(32).toString("hex");
    const codeVerifier = this.generateCodeVerifier();
    const codeChallenge = this.generateCodeChallenge(codeVerifier);

    const db = await getDb();
    await db.prepare(`
      INSERT OR REPLACE INTO oauth_states (state, tenant_id, platform, code_verifier, created_at, expires_at)
      VALUES (?, ?, 'meta', ?, datetime('now'), datetime('now', '+10 minutes'))
    `).run(state, tenantId, codeVerifier);

    const params = new URLSearchParams({
      client_id: this.config.oauth.clientId,
      redirect_uri: this.config.oauth.redirectUri,
      response_type: "code",
      scope: this.config.oauth.scopes.join(","),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });

    // Facebook Login for Business requires a real config_id. Never send an
    // empty one — Meta rejects the dialog with "Invalid config id".
    const configId = (process.env.META_CONFIG_ID || "").trim();
    if (configId && configId !== "CHANGE_ME") {
      params.set("config_id", configId);
      params.set("override_default_response_type", "true");
    }

    return { url: `${this.config.oauth.authUrl}?${params.toString()}`, state, codeVerifier };
  }

  async handleCallback(code: string, state: string, codeVerifier?: string): Promise<OAuthTokens> {
    const params = new URLSearchParams({
      client_id: this.config.oauth.clientId,
      client_secret: this.config.oauth.clientSecret,
      redirect_uri: this.config.oauth.redirectUri,
      code,
    });

    if (codeVerifier) params.set("code_verifier", codeVerifier);

    const result = await fetch(`${this.config.oauth.tokenUrl}?${params.toString()}`, { signal: AbortSignal.timeout(15000), });
    if (!result.ok) {
      const error = await result.text();
      throw new Error(`Meta OAuth failed: ${error}`);
    }

    const data = await result.json();

    // The authorization-code exchange returns a short-lived (~1h) user token.
    // Exchange it immediately for a long-lived (~60 day) token so stored
    // integrations do not expire after the first hour. Failure is non-fatal:
    // fall back to the short-lived token.
    let accessToken: string = data.access_token;
    let expiresInSec: number | undefined = typeof data.expires_in === "number" ? data.expires_in : undefined;
    try {
      const longLived = await this.exchangeForLongLivedToken(data.access_token);
      if (longLived?.access_token) {
        accessToken = longLived.access_token;
        expiresInSec = typeof longLived.expires_in === "number" ? longLived.expires_in : 60 * 24 * 60 * 60;
      }
    } catch {
      // Keep the short-lived token; refreshToken() can re-exchange later.
    }

    return {
      accessToken,
      // Meta does not issue a separate refresh token; the long-lived token
      // itself is re-exchangeable via refreshToken().
      refreshToken: accessToken,
      expiresAt: expiresInSec ? Date.now() + expiresInSec * 1000 : Date.now() + 60 * 24 * 60 * 60 * 1000,
      tokenType: data.token_type || "bearer",
      scope: (data.scope || "").split(","),
    };
  }

  private async exchangeForLongLivedToken(shortLivedToken: string): Promise<{ access_token?: string; expires_in?: number } | null> {
    const params = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: this.config.oauth.clientId,
      client_secret: this.config.oauth.clientSecret,
      fb_exchange_token: shortLivedToken,
    });
    const result = await fetch(`${this.config.oauth.tokenUrl}?${params.toString()}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!result.ok) return null;
    return (await result.json()) as { access_token?: string; expires_in?: number };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    const params = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: this.config.oauth.clientId,
      client_secret: this.config.oauth.clientSecret,
      fb_exchange_token: refreshToken,
    });

    const result = await fetch(`${this.config.oauth.tokenUrl}?${params.toString()}`, { signal: AbortSignal.timeout(15000), });
    if (!result.ok) throw new Error("Meta token refresh failed");

    const data = await result.json();
    const expiresInSec = typeof data.expires_in === "number" ? data.expires_in : 60 * 24 * 60 * 60;
    return {
      accessToken: data.access_token,
      // Meta re-exchange issues a fresh long-lived token; persist it as the
      // new refresh token as well.
      refreshToken: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
      tokenType: "bearer",
      scope: [],
    };
  }

  async validateToken(accessToken: string): Promise<boolean> {
    const result = await this.get<{ id: string }>("me", accessToken);
    return result.success;
  }

  // ── Account ────────────────────────────────────────────

  async getAccountInfo(accessToken: string): Promise<PlatformApiResponse<AccountInfo>> {
    const result = await this.get<{ id: string; name: string }>(
      "me",
      accessToken,
      { fields: "id,name" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    // Fetch ad accounts
    const accounts = await this.get<{ data: Array<{ account_id: string; name: string; id: string }> }>(
      "me/adaccounts",
      accessToken,
      { fields: "account_id,name,id", limit: "1" }
    );

    const adAccount = accounts.data?.data?.[0];

    // Graph Marketing edges require the "act_<number>" form. The ad account
    // `id` field already includes the prefix; `account_id` is numeric only.
    const resolvedAccountId = adAccount?.id
      || (adAccount?.account_id ? this.normalizeAccountId(adAccount.account_id) : result.data.id);

    return {
      success: true,
      data: {
        id: resolvedAccountId,
        name: adAccount?.name || result.data.name,
        businessId: result.data.id,
        config: {
          pixelId: process.env.META_PIXEL_ID || "",
          accountId: resolvedAccountId,
          accountNumber: adAccount?.account_id || "",
        },
      },
      latencyMs: result.latencyMs,
    };
  }

  // Graph Marketing API ad-account nodes are addressed as "act_<number>".
  // Accept the numeric form stored by older connections and normalise it.
  private normalizeAccountId(accountId: string | undefined | null): string {
    const id = (accountId || "").trim();
    if (!id) return "";
    if (/^act_\d+$/i.test(id)) return id;
    if (/^\d+$/.test(id)) return `act_${id}`;
    return id;
  }

  // Resolve an account-scoped call: normalise a supplied id, otherwise look
  // up the token's first ad account (which already has the act_ prefix).
  private async resolveAccountId(accessToken: string, accountId?: string | null): Promise<string> {
    const normalized = this.normalizeAccountId(accountId);
    if (normalized) return normalized;
    return this.getAdAccountId(accessToken);
  }

  // ── Campaigns ──────────────────────────────────────────

  async listCampaigns(
    accessToken: string,
    accountId: string
  ): Promise<PlatformApiResponse<PlatformCampaign[]>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const result = await this.get<{
      data: Array<{
        id: string;
        name: string;
        status: string;
        objective: string;
        daily_budget: string;
        created_time: string;
        updated_time: string;
      }>;
    }>(
      `${resolvedAccountId}/campaigns`,
      accessToken,
      { fields: "id,name,status,objective,daily_budget,created_time,updated_time", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const campaigns: PlatformCampaign[] = result.data.data.map(c => ({
      id: c.id,
      platformId: "meta" as PlatformId,
      name: c.name,
      status: c.status === "ACTIVE" ? "active" : c.status === "PAUSED" ? "paused" : "archived",
      objective: c.objective,
      dailyBudget: parseFloat(c.daily_budget || "0") / 100,
      createdAt: c.created_time,
      updatedAt: c.updated_time,
    }));

    return { success: true, data: campaigns, latencyMs: result.latencyMs };
  }

  async getCampaign(accessToken: string, campaignId: string): Promise<PlatformApiResponse<PlatformCampaign>> {
    const result = await this.get<{
      id: string;
      name: string;
      status: string;
      objective: string;
      daily_budget: string;
      created_time: string;
      updated_time: string;
    }>(
      campaignId,
      accessToken,
      { fields: "id,name,status,objective,daily_budget,created_time,updated_time" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const c = result.data;
    return {
      success: true,
      data: {
        id: c.id,
        platformId: "meta",
        name: c.name,
        status: c.status === "ACTIVE" ? "active" : c.status === "PAUSED" ? "paused" : "archived",
        objective: c.objective,
        dailyBudget: parseFloat(c.daily_budget || "0") / 100,
        createdAt: c.created_time,
        updatedAt: c.updated_time,
      },
      latencyMs: result.latencyMs,
    };
  }

  async getCampaignMetrics(
    accessToken: string,
    campaignId: string,
    dateRange: { start: string; end: string }
  ): Promise<PlatformApiResponse<PlatformCampaignMetrics>> {
    const result = await this.get<{
      data: Array<{
        impressions: string;
        clicks: string;
        actions: Array<{ action_type: string; value: string }>;
        spend: string;
        cpc: string;
        cpm: string;
        ctr: string;
        frequency: string;
        reach: string;
      }>;
    }>(
      `${campaignId}/insights`,
      accessToken,
      {
        fields: "impressions,clicks,actions,spend,cpc,cpm,ctr,frequency,reach",
        time_range: JSON.stringify({ since: dateRange.start, until: dateRange.end }),
        level: "campaign",
      }
    );

    if (!result.success || !result.data?.data?.[0]) {
      return { ...result, data: undefined };
    }

    const d = result.data.data[0];
    const conversions = d.actions?.find(a => a.action_type === "offsite_conversion")?.value || "0";
    const purchaseValue = d.actions?.find(a => a.action_type === "purchase")?.value || "0";
    const impressions = parseInt(d.impressions || "0");
    const clicks = parseInt(d.clicks || "0");
    const spend = parseFloat(d.spend || "0");
    const convCount = parseInt(conversions);

    return {
      success: true,
      data: {
        campaignId,
        platformId: "meta",
        impressions,
        clicks,
        conversions: convCount,
        conversionValue: parseFloat(purchaseValue),
        spend,
        revenue: parseFloat(purchaseValue),
        roas: spend > 0 ? parseFloat(purchaseValue) / spend : 0,
        cpc: parseFloat(d.cpc || "0"),
        cpm: parseFloat(d.cpm || "0"),
        ctr: parseFloat(d.ctr || "0"),
        conversionRate: clicks > 0 ? (convCount / clicks) * 100 : 0,
        frequency: parseFloat(d.frequency || "0"),
        reach: parseInt(d.reach || "0"),
        period: dateRange,
      },
      latencyMs: result.latencyMs,
    };
  }

  // ── Conversions API (CAPI) ─────────────────────────────

  async sendConversion(
    accessToken: string,
    event: ConversionEvent
  ): Promise<ConversionDeliveryResult> {
    const start = Date.now();

    try {
      const pixelId = process.env.META_PIXEL_ID || "";
      if (!pixelId) {
        return { platform: "meta", success: false, latencyMs: Date.now() - start, error: "No pixel ID configured" };
      }

      // Build Meta CAPI payload
      const userData: Record<string, any> = {};
      if (event.userData.email) userData.em = this.hashEmail(event.userData.email);
      if (event.userData.phone) userData.ph = this.hashPhone(event.userData.phone);
      if (event.userData.externalId) userData.external_id = event.userData.externalId;
      if (event.userData.fbc) userData.fbc = event.userData.fbc;
      if (event.userData.fbp) userData.fbp = event.userData.fbp;
      if (event.userData.ipAddress) userData.client_ip_address = event.userData.ipAddress;
      if (event.userData.userAgent) userData.client_user_agent = event.userData.userAgent;

      const customData: Record<string, any> = {
        currency: event.customData.currency,
        value: event.customData.value,
      };
      if (event.customData.orderId) customData.order_id = event.customData.orderId;
      if (event.customData.contentName) customData.content_name = event.customData.contentName;
      if (event.customData.contentIds) customData.content_ids = event.customData.contentIds;
      if (event.customData.predictedLtv90d !== undefined) customData.predicted_ltv_90d = event.customData.predictedLtv90d;
      if (event.customData.ltvSegment) customData.ltv_segment = event.customData.ltvSegment;
      if (event.customData.bidMultiplier !== undefined) customData.bid_multiplier = event.customData.bidMultiplier;

      const payload = {
        data: [{
          event_name: event.eventName,
          event_time: event.eventTime,
          user_data: userData,
          custom_data: customData,
          action_source: "website",
          event_source_url: event.userData.ipAddress ? `https://${event.userData.ipAddress}` : undefined,
        }],
      };

      const result = await this.post<{ events_received: number }>(
        `${pixelId}/events`,
        accessToken,
        payload
      );

      return {
        platform: "meta",
        success: result.success,
        eventId: event.customData.orderId,
        latencyMs: Date.now() - start,
        error: result.error,
        httpStatus: result.httpStatus,
      };
    } catch (error) {
      return {
        platform: "meta",
        success: false,
        latencyMs: Date.now() - start,
        error: String(error),
      };
    }
  }

  // ── Batch CAPI ─────────────────────────────────────────

  async sendConversionBatch(
    accessToken: string,
    events: ConversionEvent[]
  ): Promise<ConversionDeliveryResult[]> {
    const results: ConversionDeliveryResult[] = [];

    // Meta supports batch of up to 1000 events
    const BATCH_SIZE = 100;
    for (let i = 0; i < events.length; i += BATCH_SIZE) {
      const batch = events.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.allSettled(
        batch.map(event => this.sendConversion(accessToken, event))
      );
      for (const result of batchResults) {
        if (result.status === "fulfilled") {
          results.push(result.value);
        }
      }
    }

    return results;
  }

  // ── Campaign Write Operations ───────────────────────────

  async updateCampaign(
    accessToken: string,
    campaignId: string,
    updates: { dailyBudget?: number; status?: "ACTIVE" | "PAUSED"; name?: string }
  ): Promise<PlatformApiResponse<{ id: string }>> {
    const fields: Record<string, any> = {};
    if (updates.dailyBudget !== undefined) fields.daily_budget = Math.round(updates.dailyBudget * 100);
    if (updates.status !== undefined) fields.status = updates.status;
    if (updates.name !== undefined) fields.name = updates.name;

    return this.post<{ id: string }>(campaignId, accessToken, fields);
  }

  async pauseCampaign(accessToken: string, campaignId: string): Promise<PlatformApiResponse<{ id: string }>> {
    return this.updateCampaign(accessToken, campaignId, { status: "PAUSED" });
  }

  async resumeCampaign(accessToken: string, campaignId: string): Promise<PlatformApiResponse<{ id: string }>> {
    return this.updateCampaign(accessToken, campaignId, { status: "ACTIVE" });
  }

  async getAdSets(accessToken: string, campaignId: string): Promise<PlatformApiResponse<AdSet[]>> {
    const result = await this.get<{
      data: Array<{ id: string; name: string; status: string; bid_amount?: string; daily_budget?: string }>;
    }>(
      `${campaignId}/adsets`,
      accessToken,
      { fields: "id,name,status,bid_amount,daily_budget", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const adSets: AdSet[] = result.data.data.map(s => ({
      id: s.id,
      campaignId,
      name: s.name,
      status: s.status,
      bidAmount: s.bid_amount !== undefined ? parseFloat(s.bid_amount) / 100 : undefined,
      dailyBudget: s.daily_budget !== undefined ? parseFloat(s.daily_budget) / 100 : undefined,
    }));

    return { success: true, data: adSets, latencyMs: result.latencyMs };
  }

  async updateAdSet(
    accessToken: string,
    adSetId: string,
    updates: { bidAmount?: number; dailyBudget?: number; status?: string }
  ): Promise<PlatformApiResponse<{ id: string }>> {
    const fields: Record<string, unknown> = {};
    if (updates.bidAmount !== undefined) fields.bid_amount = Math.round(updates.bidAmount * 100);
    if (updates.dailyBudget !== undefined) fields.daily_budget = Math.round(updates.dailyBudget * 100);
    if (updates.status !== undefined) fields.status = updates.status;

    return this.post<{ id: string }>(adSetId, accessToken, fields);
  }

  async setBid(
    accessToken: string,
    adSetId: string,
    bidAmount: number
  ): Promise<PlatformApiResponse<{ id: string }>> {
    return this.updateAdSet(accessToken, adSetId, { bidAmount });
  }

  // ── Custom Audiences ─────────────────────────────────────

  async createCustomAudience(
    accessToken: string,
    params: {
      name: string;
     Subtype: "CUSTOM" | "LOOKALIKE";
      description?: string;
      customerFile?: { emails?: string[]; phones?: string[]; externalIds?: string[] };
    }
  ): Promise<PlatformApiResponse<{ id: string }>> {
    const body: Record<string, any> = {
      name: params.name,
      subtype: params.Subtype,
      description: params.description || "",
      customer_file_source: "USER_PROVIDED",
    };

    if (params.customerFile) {
      const fileEntries: string[][] = [];
      if (params.customerFile.emails) {
        for (const email of params.customerFile.emails) {
          fileEntries.push(["", "", this.hashEmail(email), "", ""]);
        }
      }
      if (params.customerFile.phones) {
        for (const phone of params.customerFile.phones) {
          fileEntries.push(["", "", "", this.hashPhone(phone), ""]);
        }
      }
      if (params.customerFile.externalIds) {
        for (const id of params.customerFile.externalIds) {
          fileEntries.push(["", "", "", "", id]);
        }
      }
      if (fileEntries.length > 0) {
        body.schema = ["EMAIL", "PHONE", "EXTERNAL_ID"];
        body.file = {
          data: fileEntries,
          format: "ARRAY",
        };
      }
    }

    const accountId = await this.getAdAccountId(accessToken);
    return this.post<{ id: string }>(`${accountId}/customaudiences`, accessToken, body);
  }

  async addToCustomAudience(
    accessToken: string,
    audienceId: string,
    users: { emails?: string[]; phones?: string[]; externalIds?: string[] }
  ): Promise<PlatformApiResponse<{ audience_id: string; num_matched: number }>> {
    const fileEntries: string[][] = [];
    if (users.emails) {
      for (const email of users.emails) {
        fileEntries.push(["", "", this.hashEmail(email), "", ""]);
      }
    }
    if (users.phones) {
      for (const phone of users.phones) {
        fileEntries.push(["", "", "", this.hashPhone(phone), ""]);
      }
    }
    if (users.externalIds) {
      for (const id of users.externalIds) {
        fileEntries.push(["", "", "", "", id]);
      }
    }

    return this.post<{ audience_id: string; num_matched: number }>(
      `${audienceId}/users`,
      accessToken,
      {
        schema: ["EMAIL", "PHONE", "EXTERNAL_ID"],
        file: { data: fileEntries, format: "ARRAY" },
        operation: "Add",
      }
    );
  }

  async removeFromCustomAudience(
    accessToken: string,
    audienceId: string,
    users: { emails?: string[]; phones?: string[]; externalIds?: string[] }
  ): Promise<PlatformApiResponse<{ audience_id: string; num_matched: number }>> {
    const fileEntries: string[][] = [];
    if (users.emails) {
      for (const email of users.emails) {
        fileEntries.push(["", "", this.hashEmail(email), "", ""]);
      }
    }
    if (users.phones) {
      for (const phone of users.phones) {
        fileEntries.push(["", "", "", this.hashPhone(phone), ""]);
      }
    }
    if (users.externalIds) {
      for (const id of users.externalIds) {
        fileEntries.push(["", "", "", "", id]);
      }
    }

    return this.post<{ audience_id: string; num_matched: number }>(
      `${audienceId}/users`,
      accessToken,
      {
        schema: ["EMAIL", "PHONE", "EXTERNAL_ID"],
        file: { data: fileEntries, format: "ARRAY" },
        operation: "Remove",
      }
    );
  }

  private async getAdAccountId(accessToken: string): Promise<string> {
    const result = await this.get<{ data: Array<{ id: string }> }>(
      "me/adaccounts",
      accessToken,
      { fields: "id", limit: "1" }
    );
    if (result.success && result.data?.data?.[0]) {
      return result.data.data[0].id;
    }
    throw new Error("No ad account found for this token");
  }

  // ── Ad Creatives (Marketing API) ──────────────────────

  async listAdCreatives(accessToken: string, accountId: string): Promise<PlatformApiResponse<AdCreative[]>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${resolvedAccountId}/adcreatives`,
      accessToken,
      { fields: "id,name,object_type,object_id,status,created_time,updated_time", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const adCreatives: AdCreative[] = (result.data.data || []).map(row => this.mapRawAdCreative(row));

    return { success: true, data: adCreatives, latencyMs: result.latencyMs };
  }

  async listAdSetAdCreatives(accessToken: string, adSetId: string): Promise<PlatformApiResponse<AdCreative[]>> {
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${adSetId}/adcreatives`,
      accessToken,
      { fields: "id,name,object_type,object_id,status,created_time,updated_time", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const adCreatives: AdCreative[] = (result.data.data || []).map(row => this.mapRawAdCreative(row));

    return { success: true, data: adCreatives, latencyMs: result.latencyMs };
  }

  async getAdCreative(accessToken: string, creativeId: string): Promise<PlatformApiResponse<AdCreative>> {
    const result = await this.get<Record<string, unknown>>(
      creativeId,
      accessToken,
      { fields: "id,name,object_type,object_id,status,created_time,updated_time" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapRawAdCreative(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async createAdCreative(accessToken: string, params: AdCreativeParams): Promise<PlatformApiResponse<AdCreative>> {
    const body: Record<string, unknown> = { name: params.name };
    if (params.status !== undefined) {
      body.status = params.status;
    }

    const result = await this.post<Record<string, unknown>>(
      `${params.objectId}/adcreatives`,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapRawAdCreative(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async updateAdCreative(accessToken: string, creativeId: string, updates: AdCreativeUpdate): Promise<PlatformApiResponse<AdCreative>> {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) {
      body.name = updates.name;
    }
    if (updates.status !== undefined) {
      body.status = updates.status;
    }

    const result = await this.post<Record<string, unknown>>(
      creativeId,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapRawAdCreative(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteAdCreative(accessToken: string, creativeId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(creativeId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Create / Delete Campaign, Ad Set, Ad ──────────────

  async createCampaign(accessToken: string, params: CampaignCreateParams): Promise<PlatformApiResponse<PlatformCampaign>> {
    const accountId = await this.getAdAccountId(accessToken);
    const body: Record<string, unknown> = { name: params.name };
    if (params.objective !== undefined) {
      body.objective = params.objective;
    }
    if (params.dailyBudget !== undefined) {
      body.daily_budget = this.dollarsToCents(params.dailyBudget);
    }
    if (params.lifetimeBudget !== undefined) {
      body.lifetime_budget = this.dollarsToCents(params.lifetimeBudget);
    }
    if (params.bidStrategy !== undefined) {
      body.bid_strategy = params.bidStrategy;
    }
    if (params.targeting !== undefined) {
      body.targeting = params.targeting;
    }

    const result = await this.post<Record<string, unknown>>(
      `${accountId}/campaigns`,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapRawCampaign(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteCampaign(accessToken: string, campaignId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(campaignId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async createAdSet(accessToken: string, campaignId: string, params: AdSetCreateParams): Promise<PlatformApiResponse<AdSet>> {
    const body: Record<string, unknown> = { name: params.name };
    if (params.dailyBudget !== undefined) {
      body.daily_budget = this.dollarsToCents(params.dailyBudget);
    }
    if (params.bidStrategy !== undefined) {
      body.bid_strategy = params.bidStrategy;
    }
    if (params.targeting !== undefined) {
      body.targeting = params.targeting;
    }

    const result = await this.post<Record<string, unknown>>(
      `${campaignId}/adsets`,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapRawAdSet(result.data, campaignId),
      latencyMs: result.latencyMs,
    };
  }

  async deleteAdSet(accessToken: string, adSetId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(adSetId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async createAd(accessToken: string, params: AdCreateParams & { adSetId: string }): Promise<PlatformApiResponse<unknown>> {
    const body: Record<string, unknown> = {
      name: params.name,
      creative_id: params.creativeIds ? params.creativeIds.join(",") : undefined,
    };

    const result = await this.post<unknown>(
      `${params.adSetId}/ads`,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async deleteAd(accessToken: string, adId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(adId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async deleteCustomAudience(accessToken: string, audienceId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(audienceId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Ads (Read / Update) ───────────────────────────────

  async listAds(accessToken: string, adSetId: string): Promise<PlatformApiResponse<MetaAd[]>> {
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${adSetId}/ads`,
      accessToken,
      { fields: "id,name,status,adset_id,creative{id},created_time,updated_time", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: (result.data.data || []).map(row => this.mapRawAd(row)),
      latencyMs: result.latencyMs,
    };
  }

  async getAd(accessToken: string, adId: string): Promise<PlatformApiResponse<MetaAd>> {
    const result = await this.get<Record<string, unknown>>(
      adId,
      accessToken,
      { fields: "id,name,status,adset_id,creative{id},created_time,updated_time" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return { success: true, data: this.mapRawAd(result.data), latencyMs: result.latencyMs };
  }

  async updateAd(
    accessToken: string,
    adId: string,
    updates: { name?: string; status?: "ACTIVE" | "PAUSED" }
  ): Promise<PlatformApiResponse<MetaAd>> {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) body.name = updates.name;
    if (updates.status !== undefined) body.status = updates.status;

    // Meta Graph updates use POST to the object edge (not PATCH).
    const result = await this.post<{ id?: string }>(adId, accessToken, body);

    if (!result.success) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: {
        id: result.data?.id || adId,
        name: updates.name ?? "",
        status: updates.status ?? "",
      },
      latencyMs: result.latencyMs,
    };
  }

  // ── Ad Media Assets ────────────────────────────────────

  // Upload an ad image (multipart/form-data). Meta returns a hash used when
  // constructing image creatives (image_hash).
  async uploadAdImage(
    accessToken: string,
    accountId: string,
    image: { data: Buffer; filename: string }
  ): Promise<PlatformApiResponse<MetaAdImage>> {
    const start = Date.now();
    try {
      const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
      const form = new FormData();
      form.append("image_file", new Blob([new Uint8Array(image.data)]), image.filename);
      form.append("access_token", accessToken);

      const response = await fetch(`${this.config.apiBaseUrl}/${resolvedAccountId}/adimages`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(60000),
      });

      const json = (await response.json().catch(() => null)) as {
        images?: Record<string, { hash: string; url?: string }>;
        error?: { message?: string };
      } | null;

      if (!response.ok || !json?.images) {
        return {
          success: false,
          error: json?.error?.message || `Meta image upload failed (HTTP ${response.status})`,
          httpStatus: response.status,
          latencyMs: Date.now() - start,
        };
      }

      const first = Object.values(json.images)[0];
      return {
        success: true,
        data: { hash: first.hash, url: first.url },
        httpStatus: response.status,
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        latencyMs: Date.now() - start,
      };
    }
  }

  // Upload a video by public URL. Meta fetches and transcodes it asynchronously;
  // the returned video id is used in video creatives.
  async uploadAdVideoFromUrl(
    accessToken: string,
    accountId: string,
    video: { fileUrl: string; title?: string }
  ): Promise<PlatformApiResponse<MetaAdVideo>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const body: Record<string, unknown> = { file_url: video.fileUrl };
    if (video.title !== undefined) body.title = video.title;

    const result = await this.post<{ id: string }>(
      `${resolvedAccountId}/advideos`,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return { success: true, data: { id: result.data.id }, latencyMs: result.latencyMs };
  }

  // ── Internal Mappers ───────────────────────────────────

  private mapRawAdCreative(row: Record<string, unknown>): AdCreative {
    const status = typeof row.status === "string" ? row.status : "ACTIVE";
    const objectType = typeof row.object_type === "string" && row.object_type === "AD" ? "AD" : "AD_SET";
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      objectType,
      objectId: String(row.object_id ?? ""),
      status: status as AdCreative["status"],
      createdTime: typeof row.created_time === "string" ? row.created_time : undefined,
      updatedTime: typeof row.updated_time === "string" ? row.updated_time : undefined,
    };
  }

  private mapRawCampaign(row: Record<string, unknown>): PlatformCampaign {
    const status = typeof row.status === "string" ? row.status : "";
    return {
      id: String(row.id ?? ""),
      platformId: "meta",
      name: String(row.name ?? ""),
      status: status === "ACTIVE" ? "active" : status === "PAUSED" ? "paused" : "archived",
      objective: typeof row.objective === "string" ? row.objective : "",
      dailyBudget: this.centsToDollars(row.daily_budget),
      lifetimeBudget: row.lifetime_budget !== undefined ? this.centsToDollars(row.lifetime_budget) : undefined,
      bidStrategy: typeof row.bid_strategy === "string" ? row.bid_strategy : undefined,
      targeting: row.targeting !== undefined && typeof row.targeting === "object" ? row.targeting as Record<string, unknown> : undefined,
      createdAt: typeof row.created_time === "string" ? row.created_time : "",
      updatedAt: typeof row.updated_time === "string" ? row.updated_time : "",
    };
  }

  private mapRawAdSet(row: Record<string, unknown>, campaignId: string): AdSet {
    return {
      id: String(row.id ?? ""),
      campaignId,
      name: String(row.name ?? ""),
      status: typeof row.status === "string" ? row.status : "",
      bidAmount: row.bid_amount !== undefined ? this.centsToDollars(row.bid_amount) : undefined,
      dailyBudget: row.daily_budget !== undefined ? this.centsToDollars(row.daily_budget) : undefined,
    };
  }

  private mapRawAd(row: Record<string, unknown>): MetaAd {
    const creative = row.creative && typeof row.creative === "object"
      ? row.creative as Record<string, unknown>
      : undefined;
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      status: typeof row.status === "string" ? row.status : "",
      adSetId: row.adset_id !== undefined ? String(row.adset_id) : undefined,
      creativeId: creative?.id !== undefined ? String(creative.id) : undefined,
      createdTime: typeof row.created_time === "string" ? row.created_time : undefined,
      updatedTime: typeof row.updated_time === "string" ? row.updated_time : undefined,
    };
  }

  private centsToDollars(cents: unknown): number {
    if (cents === undefined || cents === null || cents === "") return 0;
    const parsed = typeof cents === "string" ? parseFloat(cents) : Number(cents);
    return Number.isFinite(parsed) ? parsed / 100 : 0;
  }

  private dollarsToCents(dollars: number): number {
    return Math.round(dollars * 100);
  }

  // ── Flexible Insights (Marketing API) ───────────────────

  async getFlexibleInsights(accessToken: string, request: MetaInsightsRequest): Promise<PlatformApiResponse<MetaInsightsResult>> {
    this.assertValidInsightsObjectType(request.objectType);
    const objectId = await this.resolveInsightsObjectId(accessToken, request.objectId);
    const result = await this.get<{ data: Array<Record<string, unknown>>; paging?: Record<string, unknown> }>(
      `${objectId}/insights`,
      accessToken,
      this.buildInsightsQueryParams(request)
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const data: MetaInsightsResult = {
      data: result.data.data ?? [],
      paging: result.data.paging,
    };
    return { ...result, data };
  }

  async requestInsightsReport(accessToken: string, request: MetaInsightsRequest): Promise<PlatformApiResponse<MetaInsightsTask>> {
    this.assertValidInsightsObjectType(request.objectType);
    const objectId = await this.resolveInsightsObjectId(accessToken, request.objectId);
    // POST to the insights edge creates an Ad Report Run (asynchronous job).
    const result = await this.post<{ report_run_id?: string; id?: string }>(
      `${objectId}/insights`,
      accessToken,
      this.buildInsightsRequestBody(request)
    );

    const reportRunId = result.data?.report_run_id || result.data?.id;
    if (!result.success || !reportRunId) {
      return { ...result, data: undefined };
    }

    const data: MetaInsightsTask = { task_id: reportRunId, status: "QUEUED" };
    return { ...result, data };
  }

  async getInsightsReportStatus(accessToken: string, reportRunId: string): Promise<PlatformApiResponse<MetaInsightsReportStatus>> {
    const result = await this.get<{
      id?: string;
      async_status?: string;
      async_percent_completion?: number;
      is_running?: boolean;
    }>(
      reportRunId,
      accessToken,
      { fields: "async_status,async_percent_completion,is_running" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const status = result.data.async_status || "UNKNOWN";
    const percentComplete = typeof result.data.async_percent_completion === "number"
      ? result.data.async_percent_completion
      : status === "Job Completed" ? 100 : 0;

    return {
      ...result,
      data: {
        reportRunId,
        status,
        percentComplete,
        isRunning: result.data.is_running ?? !/completed|failed/i.test(status),
      },
    };
  }

  async getInsightsReport(accessToken: string, reportRunId: string): Promise<PlatformApiResponse<MetaInsightsResult>> {
    // Completed report runs expose their rows under /{report-run-id}/insights.
    const result = await this.get<{ data: Array<Record<string, unknown>>; paging?: Record<string, unknown> }>(
      `${reportRunId}/insights`,
      accessToken
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const data: MetaInsightsResult = {
      data: result.data.data ?? [],
      paging: result.data.paging,
    };
    return { ...result, data };
  }

  // ── Flexible Insights Helpers ───────────────────────────

  private assertValidInsightsObjectType(objectType: string): void {
    const validTypes = ["campaign", "adset", "ad", "adaccount", "product", "dataset"];
    if (!validTypes.includes(objectType)) {
      throw new Error(`Invalid insights objectType: ${objectType}`);
    }
  }

  private async resolveInsightsObjectId(accessToken: string, objectId?: string): Promise<string> {
    if (objectId) {
      return objectId;
    }
    return this.getAdAccountId(accessToken);
  }

  private buildInsightsQueryParams(request: MetaInsightsRequest): Record<string, string> {
    const params: Record<string, string> = {};
    if (request.datePreset !== undefined) {
      params.date_preset = request.datePreset;
    } else if (request.since !== undefined || request.until !== undefined) {
      params.time_range = JSON.stringify({ since: request.since, until: request.until });
    }
    if (request.fields !== undefined) {
      params.fields = request.fields.join(",");
    }
    if (request.breakdowns !== undefined) {
      params.breakdowns = request.breakdowns.join(",");
    }
    if (request.timeIncrement !== undefined) {
      params.time_increment = String(request.timeIncrement);
    }
    if (request.level !== undefined) {
      params.level = request.level;
    }
    return params;
  }

  private buildInsightsRequestBody(request: MetaInsightsRequest): Record<string, unknown> {
    const body: Record<string, unknown> = {};
    if (request.datePreset !== undefined) {
      body.date_preset = request.datePreset;
    } else if (request.since !== undefined || request.until !== undefined) {
      body.time_range = JSON.stringify({ since: request.since, until: request.until });
    }
    if (request.fields !== undefined) {
      body.fields = request.fields.join(",");
    }
    if (request.breakdowns !== undefined) {
      body.breakdowns = request.breakdowns.join(",");
    }
    if (request.timeIncrement !== undefined) {
      body.time_increment = request.timeIncrement;
    }
    if (request.level !== undefined) {
      body.level = request.level;
    }
    return body;
  }

  // ── Product Catalogs (Marketing API) ──────────────────────

  async listProductCatalogs(accessToken: string, accountId: string): Promise<PlatformApiResponse<ProductCatalog[]>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${resolvedAccountId}/productcatalogs`,
      accessToken,
      { fields: "id,name,category", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const productCatalogs: ProductCatalog[] = (result.data.data || []).map(row => this.mapProductCatalogRow(row));

    return { success: true, data: productCatalogs, latencyMs: result.latencyMs };
  }

  async createProductCatalog(accessToken: string, params: ProductCatalogParams): Promise<PlatformApiResponse<ProductCatalog>> {
    const accountId = await this.getAdAccountId(accessToken);
    const result = await this.post<Record<string, unknown>>(
      `${accountId}/productcatalogs`,
      accessToken,
      { name: params.name }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapProductCatalogRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async getProductCatalog(accessToken: string, catalogId: string): Promise<PlatformApiResponse<ProductCatalog>> {
    const result = await this.get<Record<string, unknown>>(
      catalogId,
      accessToken,
      { fields: "id,name,category" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapProductCatalogRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async updateProductCatalog(accessToken: string, catalogId: string, updates: { name?: string }): Promise<PlatformApiResponse<ProductCatalog>> {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) {
      body.name = updates.name;
    }

    const result = await this.post<Record<string, unknown>>(
      catalogId,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapProductCatalogRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteProductCatalog(accessToken: string, catalogId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(catalogId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Product Sets (Marketing API) ──────────────────────────

  async listProductSets(accessToken: string, catalogId: string): Promise<PlatformApiResponse<ProductSet[]>> {
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${catalogId}/product_sets`,
      accessToken,
      { fields: "id,name" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const productSets: ProductSet[] = (result.data.data || []).map(row => this.mapProductSetRow(row));

    return { success: true, data: productSets, latencyMs: result.latencyMs };
  }

  async createProductSet(accessToken: string, catalogId: string, params: ProductSetParams): Promise<PlatformApiResponse<ProductSet>> {
    const result = await this.post<Record<string, unknown>>(
      `${catalogId}/product_sets`,
      accessToken,
      { name: params.name }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapProductSetRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteProductSet(accessToken: string, productSetId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(productSetId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Products (Marketing API) ────────────────────────────

  async listProducts(accessToken: string, catalogId: string): Promise<PlatformApiResponse<Product[]>> {
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${catalogId}/products`,
      accessToken,
      { fields: "id,name,sku" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const products: Product[] = (result.data.data || []).map(row => this.mapProductRow(row));

    return { success: true, data: products, latencyMs: result.latencyMs };
  }

  async createProduct(accessToken: string, catalogId: string, params: ProductParams): Promise<PlatformApiResponse<Product>> {
    const result = await this.post<Record<string, unknown>>(
      `${catalogId}/products`,
      accessToken,
      { name: params.name }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapProductRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteProduct(accessToken: string, productId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(productId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Datasets (Marketing API) ────────────────────────────

  async listDatasets(accessToken: string, accountId: string): Promise<PlatformApiResponse<Dataset[]>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const result = await this.get<{ data: Array<Record<string, unknown>> }>(
      `${resolvedAccountId}/datasets`,
      accessToken,
      { fields: "id,name", limit: "100" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    const datasets: Dataset[] = (result.data.data || []).map(row => this.mapDatasetRow(row));

    return { success: true, data: datasets, latencyMs: result.latencyMs };
  }

  async createDataset(accessToken: string, params: DatasetParams): Promise<PlatformApiResponse<Dataset>> {
    const accountId = await this.getAdAccountId(accessToken);
    const result = await this.post<Record<string, unknown>>(
      `${accountId}/datasets`,
      accessToken,
      { name: params.name }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapDatasetRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async getDataset(accessToken: string, datasetId: string): Promise<PlatformApiResponse<Dataset>> {
    const result = await this.get<Record<string, unknown>>(
      datasetId,
      accessToken,
      { fields: "id,name" }
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapDatasetRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async updateDataset(accessToken: string, datasetId: string, updates: { name?: string }): Promise<PlatformApiResponse<Dataset>> {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) {
      body.name = updates.name;
    }

    const result = await this.post<Record<string, unknown>>(
      datasetId,
      accessToken,
      body
    );

    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }

    return {
      success: true,
      data: this.mapDatasetRow(result.data),
      latencyMs: result.latencyMs,
    };
  }

  async deleteDataset(accessToken: string, datasetId: string): Promise<PlatformApiResponse<unknown>> {
    const result = await this.delete<unknown>(datasetId, accessToken);
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async setDatasetAccess(accessToken: string, accountId: string, datasetIds: string[]): Promise<PlatformApiResponse<unknown>> {
    const resolvedAccountId = await this.resolveAccountId(accessToken, accountId);
    const result = await this.request<unknown>(
      "PUT",
      `/${resolvedAccountId}/datasets`,
      accessToken,
      undefined,
      { datasets: datasetIds.join(",") }
    );
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  async assignUsersToDataset(accessToken: string, datasetId: string, users: DatasetUser[]): Promise<PlatformApiResponse<unknown>> {
    const fileEntries: string[][] = [];
    for (const user of users) {
      if (user.email) {
        fileEntries.push(["", "", this.hashEmail(user.email), "", ""]);
      }
      if (user.phone) {
        fileEntries.push(["", "", "", this.hashPhone(user.phone), ""]);
      }
      if (user.external_id) {
        fileEntries.push(["", "", "", "", user.external_id]);
      }
    }

    const body: Record<string, unknown> = {
      schema: ["EMAIL", "PHONE", "EXTERNAL_ID"],
      file: { data: fileEntries, format: "ARRAY" },
      operation: "Add",
    };

    const result = await this.post<unknown>(
      `${datasetId}/users`,
      accessToken,
      body
    );
    if (!result.success || !result.data) {
      return { ...result, data: undefined };
    }
    return { ...result };
  }

  // ── Product Catalog / Product Set / Product / Dataset Mappers ──

  private mapProductCatalogRow(row: Record<string, unknown>): ProductCatalog {
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      category: typeof row.category === "string" ? row.category : undefined,
    };
  }

  private mapProductSetRow(row: Record<string, unknown>): ProductSet {
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
    };
  }

  private mapProductRow(row: Record<string, unknown>): Product {
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      sku: typeof row.sku === "string" ? row.sku : undefined,
    };
  }

  private mapDatasetRow(row: Record<string, unknown>): Dataset {
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
    };
  }

  // ── Webhook Signature Verification ─────────────────────

  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(`sha256=${expectedSignature}`)
    );
  }

  parseWebhookPayload(body: unknown): PlatformWebhook {
    const b = (body && typeof body === "object" ? body : {}) as MetaWebhookBody;
    return {
      platform: "meta",
      eventType: b.entry?.[0]?.changes?.[0]?.field || "unknown",
      eventId: (b.id ?? crypto.randomBytes(16).toString("hex")).toString(),
      timestamp: b.time ?? Math.floor(Date.now() / 1000),
      data: b,
    };
  }
}

// ── Export Singleton ────────────────────────────────────────

export const metaConnector = new MetaConnector();
