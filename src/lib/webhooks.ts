import { logger } from "./logger";
// ============================================================
// Unified Webhook Handler �?" Routes platform webhooks to CAPI
// ============================================================

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { enrichConversionEvent, type ConversionEvent } from "@/lib/capi";
import { eventBus } from "@/lib/events";

export interface WebhookPayload {
  platform: string;
  eventName: string;
  eventTime: number;
  userData: {
    externalId?: string;
    email?: string;
    phone?: string;
    ipAddress?: string;
    userAgent?: string;
    fbc?: string;
    fbp?: string;
    ttclid?: string;
    lapid?: string;
    snapClickId?: string;
    pinterestClickId?: string;
    gbraid?: string;
    wbraid?: string;
  };
  customData: {
    value?: number;
    currency?: string;
    contents?: Array<{ id: string; quantity: number; price: number }>;
    contentName?: string;
    contentType?: string;
  };
}

interface WebhookContent {
  id: string;
  quantity: number;
  price: number;
}

interface MetaWebhookChange {
  field?: string;
  value?: unknown;
}

interface MetaWebhookEntry {
  id?: string;
  time?: number;
  changes?: MetaWebhookChange[];
}

interface MetaWebhookBody {
  // Native Meta object subscription payloads: { object, entry: [{ changes }] }
  object?: string;
  entry?: MetaWebhookEntry[];
  entry_time?: number;
  // Flat Conversions API-style payloads already supported by this endpoint.
  event_name?: string;
  event?: string;
  event_time?: number;
  value?: number;
  currency?: string;
  user_data?: {
    external_id?: string;
    email?: string;
    phone?: string;
    client_ip_address?: string;
    client_user_agent?: string;
    fbc?: string;
    fbp?: string;
  };
  custom_data?: {
    value?: number;
    currency?: string;
    contents?: WebhookContent[];
    content_name?: string;
    content_type?: string;
  };
}

interface GoogleWebhookBody {
  conversions?: Array<{
    type?: string;
    conversionDateTime?: number;
    conversionValue?: { monetaryValue?: number; currencyCode?: string };
    userIdentifiers?: Array<{
      externalId?: string;
      addressInfo?: { hashedEmail?: string };
      gclidInfo?: { gbraid?: string; wbraid?: string };
    }>;
  }>;
  google_key?: string;
}

interface TikTokWebhookBody {
  event?: string;
  timestamp?: number;
  external_id?: string;
  email?: string;
  ttclid?: string;
  value?: number;
  currency?: string;
  contents?: WebhookContent[];
}

interface LinkedInWebhookBody {
  eventType?: string;
  timestamp?: number;
  externalId?: string;
  hashedEmail?: string;
  lapid?: string;
  conversionValue?: number;
  currency?: string;
}

interface SnapWebhookBody {
  event?: {
    event_name?: string;
    timestamp?: number;
    value?: number;
    currency?: string;
    user?: {
      external_id?: string;
      email?: string;
      snap_click_id?: string;
    };
  };
}

interface PinterestWebhookBody {
  event_name?: string;
  event_time?: number;
  user_data?: {
    external_id?: string;
    email?: string;
    pinterest_click_id?: string;
  };
  custom_data?: {
    value?: number;
    currency?: string;
  };
}

interface TenantIntegrationIdRow {
  tenant_id: string;
}

// �"?�"? Parse Meta Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function metaContents(value: unknown): WebhookContent[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const contents = value
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => ({
      id: asString(item.id) ?? "",
      quantity: asNumber(item.quantity) ?? 1,
      price: asNumber(item.price) ?? 0,
    }))
    .filter((item) => item.id.length > 0);
  return contents.length > 0 ? contents : undefined;
}

function metaEventName(field: string | undefined, value: Record<string, unknown>): string {
  const explicit = asString(value.event_name) ?? asString(value.event);
  if (explicit) return explicit;
  switch (field) {
    case "leadgen":
    case "leadgen_export":
      return "Lead";
    case "conversions":
      return "Conversion";
    case "messages":
      return "Message";
    case "comments":
      return "Comment";
    case "mentions":
      return "Mention";
    case "feed":
      return "FeedActivity";
    default:
      return field ? field.replace(/[._]+/g, " ") : "Unknown";
  }
}

function parseMetaWebhook(body: MetaWebhookBody): WebhookPayload {
  return {
    platform: "meta",
    eventName: body.event_name || body.event || "Unknown",
    eventTime: body.event_time || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.user_data?.external_id,
      email: body.user_data?.email,
      phone: body.user_data?.phone,
      ipAddress: body.user_data?.client_ip_address,
      userAgent: body.user_data?.client_user_agent,
      fbc: body.user_data?.fbc,
      fbp: body.user_data?.fbp,
    },
    customData: {
      value: body.custom_data?.value || body.value,
      currency: body.custom_data?.currency || body.currency || "USD",
      contents: body.custom_data?.contents,
      contentName: body.custom_data?.content_name,
      contentType: body.custom_data?.content_type,
    },
  };
}

function parseMetaChange(
  change: MetaWebhookChange,
  entry: MetaWebhookEntry,
  body: MetaWebhookBody
): WebhookPayload {
  const value = asRecord(change.value) ?? {};
  const nestedUser = asRecord(value.user_data) ?? {};
  const nestedCustom = asRecord(value.custom_data) ?? {};
  const leadgenId = asString(value.leadgen_id);
  const eventTime =
    asNumber(value.event_time) ??
    asNumber(value.created_time) ??
    asNumber(entry.time) ??
    asNumber(body.entry_time) ??
    Math.floor(Date.now() / 1000);

  return {
    platform: "meta",
    eventName: metaEventName(change.field, value),
    eventTime,
    userData: {
      externalId:
        asString(value.external_id) ??
        asString(nestedUser.external_id) ??
        leadgenId ??
        asString(entry.id),
      email: asString(value.email) ?? asString(nestedUser.email),
      phone: asString(value.phone) ?? asString(nestedUser.phone),
      ipAddress:
        asString(value.client_ip_address) ?? asString(nestedUser.client_ip_address),
      userAgent:
        asString(value.client_user_agent) ?? asString(nestedUser.client_user_agent),
      fbc: asString(value.fbc) ?? asString(nestedUser.fbc),
      fbp: asString(value.fbp) ?? asString(nestedUser.fbp),
    },
    customData: {
      value: asNumber(value.value) ?? asNumber(nestedCustom.value),
      currency:
        asString(value.currency) ?? asString(nestedCustom.currency) ?? "USD",
      contents: metaContents(value.contents) ?? metaContents(nestedCustom.contents),
      contentName:
        asString(value.content_name) ?? asString(nestedCustom.content_name),
      contentType:
        asString(value.content_type) ?? asString(nestedCustom.content_type),
    },
  };
}

/**
 * Meta sends either flat conversion payloads or native object-subscription
 * notifications nested under `entry[].changes[]`. Flatten all changes into
 * one payload per change so batched deliveries are not silently dropped.
 */
export function parseMetaWebhookPayloads(body: MetaWebhookBody): WebhookPayload[] {
  if (Array.isArray(body.entry) && body.entry.length > 0) {
    const payloads: WebhookPayload[] = [];
    for (const rawEntry of body.entry) {
      const entry = asRecord(rawEntry) as MetaWebhookEntry | undefined;
      if (!entry) continue;
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const rawChange of changes) {
        const change = asRecord(rawChange) as MetaWebhookChange | undefined;
        if (!change) continue;
        payloads.push(parseMetaChange(change, entry, body));
      }
    }
    if (payloads.length > 0) return payloads;
  }
  return [parseMetaWebhook(body)];
}

// �"?�"? Parse Google Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function parseGoogleWebhook(body: GoogleWebhookBody): WebhookPayload {
  return {
    platform: "google",
    eventName: body.conversions?.[0]?.type || "conversion",
    eventTime: body.conversions?.[0]?.conversionDateTime || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.conversions?.[0]?.userIdentifiers?.[0]?.externalId,
      email: body.conversions?.[0]?.userIdentifiers?.[0]?.addressInfo?.hashedEmail,
      gbraid: body.conversions?.[0]?.userIdentifiers?.[0]?.gclidInfo?.gbraid,
      wbraid: body.conversions?.[0]?.userIdentifiers?.[0]?.gclidInfo?.wbraid,
    },
    customData: {
      value: body.conversions?.[0]?.conversionValue?.monetaryValue || 0,
      currency: body.conversions?.[0]?.conversionValue?.currencyCode || "USD",
    },
  };
}

// �"?�"? Parse TikTok Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function parseTikTokWebhook(body: TikTokWebhookBody): WebhookPayload {
  return {
    platform: "tiktok",
    eventName: body.event || "ViewContent",
    eventTime: body.timestamp || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.external_id,
      email: body.email,
      ttclid: body.ttclid,
    },
    customData: {
      value: body.value || 0,
      currency: body.currency || "USD",
      contents: body.contents,
    },
  };
}

// �"?�"? Parse LinkedIn Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function parseLinkedInWebhook(body: LinkedInWebhookBody): WebhookPayload {
  return {
    platform: "linkedin",
    eventName: body.eventType || "conversion",
    eventTime: body.timestamp || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.externalId,
      email: body.hashedEmail,
      lapid: body.lapid,
    },
    customData: {
      value: body.conversionValue || 0,
      currency: body.currency || "USD",
    },
  };
}

// �"?�"? Parse Snapchat Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function parseSnapWebhook(body: SnapWebhookBody): WebhookPayload {
  return {
    platform: "snap",
    eventName: body.event?.event_name || "conversion",
    eventTime: body.event?.timestamp || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.event?.user?.external_id,
      email: body.event?.user?.email,
      snapClickId: body.event?.user?.snap_click_id,
    },
    customData: {
      value: body.event?.value || 0,
      currency: body.event?.currency || "USD",
    },
  };
}

// �"?�"? Parse Pinterest Webhook �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

function parsePinterestWebhook(body: PinterestWebhookBody): WebhookPayload {
  return {
    platform: "pinterest",
    eventName: body.event_name || "conversion",
    eventTime: body.event_time || Math.floor(Date.now() / 1000),
    userData: {
      externalId: body.user_data?.external_id,
      email: body.user_data?.email,
      pinterestClickId: body.user_data?.pinterest_click_id,
    },
    customData: {
      value: body.custom_data?.value || 0,
      currency: body.custom_data?.currency || "USD",
    },
  };
}

// �"?�"? Webhook Signature Verification �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?
// Each platform signs POST bodies with a shared secret. Verification
// MUST be enforced in production; in dev, a missing secret allows the
// request through with a warning so local integrations still work.

type WebhookSecretConfig = { header: string; envKey: string; fallbackEnvKeys?: string[]; requireInProduction?: boolean };

const WEBHOOK_SECRETS: Record<string, WebhookSecretConfig> = {
  // Meta signs X-Hub-Signature-256 with the app secret (sha256=<hex>). Official.
  meta:      { header: "x-hub-signature-256",  envKey: "META_APP_SECRET", requireInProduction: true },
  // TikTok signs TikTok-Signature: t=<ts>,s=<hex> where s = HMAC-SHA256(secret, `${t}.${rawBody}`).
  tiktok:    { header: "tiktok-signature",      envKey: "TIKTOK_WEBHOOK_SECRET", fallbackEnvKeys: ["TIKTOK_APP_SECRET"], requireInProduction: true },
  // LinkedIn signs X-LI-Signature as hex(HMAC-SHA256(clientSecret, "hmacsha256=" + rawBody)).
  // No separate LinkedIn webhook secret; the app client secret is the key.
  linkedin:  { header: "x-li-signature",        envKey: "LINKEDIN_WEBHOOK_SECRET", fallbackEnvKeys: ["LINKEDIN_CLIENT_SECRET"], requireInProduction: true },
  // Google Ads lead-form webhooks use a google_key payload field (not a documented HMAC header).
  // If a secret is configured, we verify google_key; otherwise do not block production.
  google:    { header: "x-goog-signature",      envKey: "GOOGLE_WEBHOOK_SECRET", requireInProduction: false },
  // Snap/Pinterest inbound webhook HMAC is not confirmed by official docs in this codebase's usage.
  // Verify only when an explicit secret is configured.
  snap:      { header: "x-snap-signature",      envKey: "SNAP_WEBHOOK_SECRET", requireInProduction: false },
  pinterest: { header: "x-pinterest-signature", envKey: "PINTEREST_WEBHOOK_SECRET", requireInProduction: false },
};

function safeHexEqual(expectedHex: string, computedHex: string): boolean {
  if (expectedHex.length !== computedHex.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedHex, "hex"), Buffer.from(computedHex, "hex"));
  } catch {
    return false;
  }
}

function hmacHex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

function verifyMetaSignature(signature: string, rawBody: string, secret: string): boolean {
  const expectedHex = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  return safeHexEqual(expectedHex, hmacHex(secret, rawBody));
}

function verifyLinkedInSignature(signature: string, rawBody: string, secret: string): boolean {
  // Official: hex(HMACSHA256(clientSecret, "hmacsha256=" + rawBody))
  const official = hmacHex(secret, `hmacsha256=${rawBody}`);
  if (safeHexEqual(signature.trim(), official)) return true;
  // Legacy fallback (older app behavior signed raw body only).
  return safeHexEqual(signature.trim(), hmacHex(secret, rawBody));
}

function verifyTikTokSignature(signature: string, rawBody: string, secret: string): boolean {
  // Official: TikTok-Signature: t=<ts>,s=<hex>, signed payload `${t}.${rawBody}`
  const parts = Object.fromEntries(
    signature.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx === -1 ? [kv.trim(), ""] : [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()];
    }),
  );
  const ts = parts.t;
  const sig = parts.s;
  if (ts && sig) {
    const computed = hmacHex(secret, `${ts}.${rawBody}`);
    if (safeHexEqual(sig, computed)) {
      const ageSeconds = Math.abs(Date.now() / 1000 - Number(ts));
      // Reject stale deliveries when timestamp is parseable; tolerate missing/NaN in dev payloads.
      return !Number.isFinite(ageSeconds) || ageSeconds <= 300;
    }
  }
  // Legacy fallback: raw hex over raw body (older app behavior).
  const legacy = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  return safeHexEqual(legacy.trim(), hmacHex(secret, rawBody));
}

function verifyGenericHmacSignature(signature: string, rawBody: string, secret: string): boolean {
  const expectedHex = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  return safeHexEqual(expectedHex.trim(), hmacHex(secret, rawBody));
}

function getWebhookSecret(platform: string): string | undefined {
  const cfg = WEBHOOK_SECRETS[platform];
  if (!cfg) return undefined;
  const candidates = [cfg.envKey, ...(cfg.fallbackEnvKeys ?? [])];
  for (const key of candidates) {
    const value = process.env[key];
    if (value) return value;
  }
  return undefined;
}

function getWebhookSecretEnvLabel(platform: string): string {
  const cfg = WEBHOOK_SECRETS[platform];
  if (!cfg) return "WEBHOOK_SECRET";
  return [cfg.envKey, ...(cfg.fallbackEnvKeys ?? [])].join(" or ");
}

function verifyPlatformSignature(
  req: NextRequest,
  platform: string,
  rawBody: string
): boolean {
  const cfg = WEBHOOK_SECRETS[platform];
  if (!cfg) return true; // unknown platform �?" cannot verify

  const secret = getWebhookSecret(platform);
  if (!secret) {
    if (process.env.NODE_ENV === "production" && cfg.requireInProduction !== false) {
      logger.error(`webhook: ${getWebhookSecretEnvLabel(platform)} not set in production �?" rejecting ${platform}`, { platform });
      return false;
    }
    logger.warn(`webhook: ${getWebhookSecretEnvLabel(platform)} not set �?" allowing ${platform} webhook (no configured secret)`, { platform });
    return true;
  }

  const signature = req.headers.get(cfg.header)
    || (platform === "tiktok" ? (req.headers.get("x-tt-signature") || req.headers.get("tiktok-signature")) : null);

  // Google Ads lead-form webhooks carry google_key in payload (anti-spoofing key), not an HMAC header.
  if (!signature && platform === "google") {
    try {
      const body = JSON.parse(rawBody) as { google_key?: string; user_column_data?: Array<{ column_name?: string; string_value?: string }> };
      const payloadKey = body.google_key || body.user_column_data?.find((c) => c.column_name === "google_key")?.string_value;
      if (typeof payloadKey === "string" && payloadKey.length > 0) {
        return crypto.timingSafeEqual(Buffer.from(payloadKey), Buffer.from(secret));
      }
    } catch {
      // fall through
    }
  }

  if (!signature) {
    if (process.env.NODE_ENV === "production" && cfg.requireInProduction !== false) return false;
    logger.warn(`webhook: no signature header for ${platform} �?" allowing because signature is not required/confirmed`, { platform });
    return true;
  }

  switch (platform) {
    case "meta":
      return verifyMetaSignature(signature, rawBody, secret);
    case "linkedin":
      return verifyLinkedInSignature(signature, rawBody, secret);
    case "tiktok":
      return verifyTikTokSignature(signature, rawBody, secret);
    default:
      return verifyGenericHmacSignature(signature, rawBody, secret);
  }
}

// �"?�"? Main Webhook Handler �"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?�"?

export async function handleWebhook(
  req: NextRequest,
  platform: string
): Promise<NextResponse> {
  try {
    // Read raw body first �?" needed for HMAC signature verification.
    const rawBody = await req.text();

    if (!verifyPlatformSignature(req, platform, rawBody)) {
      logger.warn("webhook: rejected request with invalid signature", { platform });
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const parsedBody = JSON.parse(rawBody) as unknown;
    const body = asRecord(parsedBody) ?? {};

    // Parse platform-specific webhook(s). Meta can batch multiple object
    // changes in one delivery; each change becomes its own conversion event.
    let payloads: WebhookPayload[];
    switch (platform) {
      case "meta":
        payloads = parseMetaWebhookPayloads(body as MetaWebhookBody);
        break;
      case "google":
        payloads = [parseGoogleWebhook(body as GoogleWebhookBody)];
        break;
      case "tiktok":
        payloads = [parseTikTokWebhook(body as TikTokWebhookBody)];
        break;
      case "linkedin":
        payloads = [parseLinkedInWebhook(body as LinkedInWebhookBody)];
        break;
      case "snap":
        payloads = [parseSnapWebhook(body as SnapWebhookBody)];
        break;
      case "pinterest":
        payloads = [parsePinterestWebhook(body as PinterestWebhookBody)];
        break;
      default:
        return NextResponse.json({ error: `Unknown platform: ${platform}` }, { status: 400 });
    }

    if (payloads.length === 0) {
      return NextResponse.json({ error: `No webhook payloads for ${platform}` }, { status: 400 });
    }

    // Find tenant by platform integration
    const db = await getDb();
    const integration = await db.prepare(`
      SELECT tenant_id FROM tenant_integrations
      WHERE platform = ? AND status = 'active'
      LIMIT 1
    `).get<TenantIntegrationIdRow>(platform);

    if (!integration) {
      return NextResponse.json({ error: `No active integration for ${platform}` }, { status: 404 });
    }

    const consentRecord = asRecord(body.consent);
    const consent: ConversionEvent["consent"] = {
      gdpr: typeof consentRecord?.gdpr === "boolean"
        ? consentRecord.gdpr
        : typeof body.data_processing_consent === "boolean"
          ? body.data_processing_consent
          : true,
      ccpa: typeof consentRecord?.ccpa === "boolean"
        ? consentRecord.ccpa
        : body.do_not_sell !== true,
      gpc: typeof consentRecord?.gpc === "boolean" ? consentRecord.gpc : false,
    };

    // Process through CAPI enrichment pipeline
    const results = [];
    for (const payload of payloads) {
      const result = await enrichConversionEvent(integration.tenant_id, {
        platform: platform as ConversionEvent["platform"],
        eventName: payload.eventName,
        eventTime: payload.eventTime * 1000,
        userData: payload.userData,
        customData: {
          currency: payload.customData.currency || "USD",
          value: payload.customData.value || 0,
          contentName: payload.customData.contentName,
        },
        consent,
      });
      results.push(result);
    }

    const last = results[results.length - 1];
    return NextResponse.json({
      success: true,
      signalId: last.id,
      ltv: last.enriched.predictedLtv90d,
      segment: last.enriched.ltvSegment,
      processed: results.length,
      ...(results.length > 1
        ? {
            results: results.map((result) => ({
              signalId: result.id,
              ltv: result.enriched.predictedLtv90d,
              segment: result.enriched.ltvSegment,
            })),
          }
        : {}),
    });
  } catch (e) {
    logger.error("webhook: processing failed", { platform, error: String(e) });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
