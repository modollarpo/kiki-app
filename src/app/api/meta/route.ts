export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/auth";
import { decryptToken } from "@/lib/connectors/base";
import { metaConnector } from "@/lib/connectors/meta";
import { logger } from "@/lib/logger";
import type {
  AdSetCreateParams,
  CampaignCreateParams,
  MetaInsightsRequest,
} from "@/lib/connectors/types";

interface MetaIntegrationRow {
  id: string;
  access_token: string;
  refresh_token: string | null;
  config: string | null;
}

interface MetaContext {
  tenantId: string;
  accessToken: string;
  accountId: string;
  accountName: string;
}

type ConnectorResult<T> = {
  success: boolean;
  data?: T;
  error?: string;
  httpStatus?: number;
  latencyMs: number;
};

function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

function fail(error: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error, ...(code ? { code } : {}) }, { status });
}

function fromConnector<T>(result: ConnectorResult<T>) {
  if (result.success) {
    return ok(result.data ?? null);
  }
  // The failure originated from the upstream Meta Marketing API, so surface
  // it as a bad gateway while preserving Meta's error message.
  return fail(result.error || "Meta Marketing API request failed", 502, "META_UPSTREAM_ERROR");
}

async function getMetaContext(req: NextRequest): Promise<
  | { ctx: MetaContext }
  | { response: NextResponse }
> {
  const user = getUserFromRequest(req);
  if (!user) {
    return { response: fail("Unauthorized", 401, "UNAUTHORIZED") };
  }

  const db = await getDb();
  const integration = await db.prepare(`
    SELECT id, access_token, refresh_token, config
    FROM tenant_integrations
    WHERE tenant_id = ? AND platform = 'meta' AND status = 'active'
    ORDER BY connected_at DESC
    LIMIT 1
  `).get<MetaIntegrationRow>(user.tenantId);

  if (!integration) {
    return {
      response: fail(
        "Meta Ads is not connected. Connect your Meta account in Settings → Integrations.",
        409,
        "META_NOT_CONNECTED"
      ),
    };
  }

  let config: { accountId?: string; accountName?: string } = {};
  try {
    config = JSON.parse(integration.config || "{}") as typeof config;
  } catch {
    config = {};
  }

  return {
    ctx: {
      tenantId: user.tenantId,
      accessToken: decryptToken(integration.access_token),
      accountId: config.accountId || "",
      accountName: config.accountName || "",
    },
  };
}

function parseCsv(value: string | null): string[] | undefined {
  if (!value) return undefined;
  const parts = value.split(",").map(s => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

function buildInsightsRequest(sp: URLSearchParams): MetaInsightsRequest {
  const timeIncrementRaw = sp.get("timeIncrement");
  return {
    objectType: (sp.get("objectType") as MetaInsightsRequest["objectType"]) || "adaccount",
    objectId: sp.get("objectId") || undefined,
    datePreset: sp.get("datePreset") || undefined,
    since: sp.get("since") || undefined,
    until: sp.get("until") || undefined,
    fields: parseCsv(sp.get("fields")),
    breakdowns: parseCsv(sp.get("breakdowns")),
    timeIncrement: timeIncrementRaw ? Number(timeIncrementRaw) : undefined,
    level: sp.get("level") || undefined,
  };
}

// ── GET: read actions ─────────────────────────────────────

export async function GET(req: NextRequest) {
  const action = req.nextUrl.searchParams.get("action") || "status";
  const context = await getMetaContext(req);
  if ("response" in context) return context.response;
  const { ctx } = context;
  const sp = req.nextUrl.searchParams;

  try {
    switch (action) {
      case "status":
        return ok({
          connected: true,
          accountId: ctx.accountId,
          accountName: ctx.accountName,
        });

      case "campaigns":
        return fromConnector(await metaConnector.listCampaigns(ctx.accessToken, ctx.accountId));

      case "adsets": {
        const campaignId = sp.get("campaignId");
        if (!campaignId) return fail("campaignId is required");
        return fromConnector(await metaConnector.getAdSets(ctx.accessToken, campaignId));
      }

      case "ads": {
        const adSetId = sp.get("adSetId");
        if (!adSetId) return fail("adSetId is required");
        return fromConnector(await metaConnector.listAds(ctx.accessToken, adSetId));
      }

      case "creatives":
        return fromConnector(await metaConnector.listAdCreatives(ctx.accessToken, ctx.accountId));

      case "insights":
        return fromConnector(
          await metaConnector.getFlexibleInsights(ctx.accessToken, buildInsightsRequest(sp))
        );

      case "catalogs":
        return fromConnector(await metaConnector.listProductCatalogs(ctx.accessToken, ctx.accountId));

      case "product_sets": {
        const catalogId = sp.get("catalogId");
        if (!catalogId) return fail("catalogId is required");
        return fromConnector(await metaConnector.listProductSets(ctx.accessToken, catalogId));
      }

      case "products": {
        const catalogId = sp.get("catalogId");
        if (!catalogId) return fail("catalogId is required");
        return fromConnector(await metaConnector.listProducts(ctx.accessToken, catalogId));
      }

      case "datasets":
        return fromConnector(await metaConnector.listDatasets(ctx.accessToken, ctx.accountId));

      default:
        return fail(`Unknown action: ${action}`, 400, "UNKNOWN_ACTION");
    }
  } catch (error) {
    logger.error("meta/GET", { action, error: error instanceof Error ? error.message : String(error) });
    return fail(error instanceof Error ? error.message : "Meta request failed", 500);
  }
}

// ── POST: write + async actions ───────────────────────────

export async function POST(req: NextRequest) {
  const context = await getMetaContext(req);
  if ("response" in context) return context.response;
  const { ctx } = context;

  // Multipart image upload is handled before JSON parsing.
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    try {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return fail("file is required");
      const arrayBuffer = await file.arrayBuffer();
      const accountIdOverride = String(form.get("accountId") || "");
      const result = await metaConnector.uploadAdImage(
        ctx.accessToken,
        accountIdOverride || ctx.accountId,
        { data: Buffer.from(arrayBuffer), filename: file.name || "creative.png" }
      );
      return fromConnector(result);
    } catch (error) {
      logger.error("meta/upload_image", { error: error instanceof Error ? error.message : String(error) });
      return fail("Image upload failed", 500);
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("Invalid JSON body");
  }

  const action = typeof body.action === "string" ? body.action : "";
  const id = typeof body.id === "string" ? body.id : "";

  try {
    switch (action) {
      // Campaigns
      case "create_campaign": {
        const params = body.params as CampaignCreateParams | undefined;
        if (!params?.name) return fail("params.name is required");
        return fromConnector(await metaConnector.createCampaign(ctx.accessToken, params));
      }
      case "update_campaign": {
        const updates = body.updates as { dailyBudget?: number; status?: "ACTIVE" | "PAUSED"; name?: string } | undefined;
        if (!id || !updates) return fail("id and updates are required");
        return fromConnector(await metaConnector.updateCampaign(ctx.accessToken, id, updates));
      }
      case "delete_campaign":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteCampaign(ctx.accessToken, id));

      // Ad sets
      case "create_adset": {
        const campaignId = typeof body.campaignId === "string" ? body.campaignId : "";
        const params = body.params as AdSetCreateParams | undefined;
        if (!campaignId || !params?.name) return fail("campaignId and params.name are required");
        return fromConnector(await metaConnector.createAdSet(ctx.accessToken, campaignId, params));
      }
      case "update_adset": {
        const updates = body.updates as { bidAmount?: number; dailyBudget?: number; status?: string } | undefined;
        if (!id || !updates) return fail("id and updates are required");
        return fromConnector(await metaConnector.updateAdSet(ctx.accessToken, id, updates));
      }
      case "delete_adset":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteAdSet(ctx.accessToken, id));

      // Ads
      case "create_ad": {
        const adSetId = typeof body.adSetId === "string" ? body.adSetId : "";
        const name = typeof body.name === "string" ? body.name : undefined;
        const creativeIds = Array.isArray(body.creativeIds)
          ? body.creativeIds.filter((c): c is string => typeof c === "string")
          : undefined;
        if (!adSetId) return fail("adSetId is required");
        return fromConnector(await metaConnector.createAd(ctx.accessToken, { adSetId, name, creativeIds }));
      }
      case "update_ad": {
        const updates = body.updates as { name?: string; status?: "ACTIVE" | "PAUSED" } | undefined;
        if (!id || !updates) return fail("id and updates are required");
        return fromConnector(await metaConnector.updateAd(ctx.accessToken, id, updates));
      }
      case "delete_ad":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteAd(ctx.accessToken, id));

      // Ad creatives (create/delete; listing is GET creatives)
      case "create_creative": {
        const params = body.params as Parameters<typeof metaConnector.createAdCreative>[1] | undefined;
        if (!params?.name || !params.objectId || !params.objectType) {
          return fail("params.name, params.objectId and params.objectType are required");
        }
        return fromConnector(await metaConnector.createAdCreative(ctx.accessToken, params));
      }
      case "delete_creative":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteAdCreative(ctx.accessToken, id));

      // Product catalogs
      case "create_catalog": {
        const name = typeof body.name === "string" ? body.name : "";
        if (!name) return fail("name is required");
        return fromConnector(await metaConnector.createProductCatalog(ctx.accessToken, { name }));
      }
      case "delete_catalog":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteProductCatalog(ctx.accessToken, id));

      // Datasets
      case "create_dataset": {
        const name = typeof body.name === "string" ? body.name : "";
        if (!name) return fail("name is required");
        return fromConnector(await metaConnector.createDataset(ctx.accessToken, { name }));
      }
      case "delete_dataset":
        if (!id) return fail("id is required");
        return fromConnector(await metaConnector.deleteDataset(ctx.accessToken, id));

      // Async insights
      case "insights_report": {
        const request = body.request as MetaInsightsRequest | undefined;
        if (!request) return fail("request is required");
        return fromConnector(await metaConnector.requestInsightsReport(ctx.accessToken, request));
      }
      case "insights_report_status": {
        const reportRunId = typeof body.reportRunId === "string" ? body.reportRunId : "";
        if (!reportRunId) return fail("reportRunId is required");
        return fromConnector(await metaConnector.getInsightsReportStatus(ctx.accessToken, reportRunId));
      }
      case "insights_report_fetch": {
        const reportRunId = typeof body.reportRunId === "string" ? body.reportRunId : "";
        if (!reportRunId) return fail("reportRunId is required");
        return fromConnector(await metaConnector.getInsightsReport(ctx.accessToken, reportRunId));
      }

      default:
        return fail(`Unknown action: ${action}`, 400, "UNKNOWN_ACTION");
    }
  } catch (error) {
    logger.error("meta/POST", { action, error: error instanceof Error ? error.message : String(error) });
    return fail(error instanceof Error ? error.message : "Meta write request failed", 500);
  }
}
