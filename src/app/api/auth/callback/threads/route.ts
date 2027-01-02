export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { getDb, genId } from "@/lib/db";
import { getConnector } from "@/lib/connectors";
import { encryptToken } from "@/lib/connectors/base";
import { eventBus } from "@/lib/events";
import { logger } from "@/lib/logger";
import { redirectToSettings } from "@/lib/oauth-redirect";

interface OAuthStateRow {
  state: string;
  tenant_id: string;
  platform: string;
  code_verifier: string | null;
  expires_at: string;
}

const PLATFORM = "threads";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const oauthError = searchParams.get("error");
  if (oauthError) {
    const desc = searchParams.get("error_description") || oauthError;
    logger.warn("[Threads OAuth] Provider returned error", { error: oauthError, desc });
    return redirectToSettings(req, { oauth_error: desc, platform: PLATFORM });
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!code || !state) {
    return redirectToSettings(req, { oauth_error: "Missing code or state", platform: PLATFORM });
  }

  try {
    const db = await getDb();
    const stateRecord = await db
      .prepare(
        `
      SELECT state, tenant_id, platform, code_verifier, expires_at
      FROM oauth_states
      WHERE state = ? AND platform = 'threads' AND expires_at > datetime('now')
    `
      )
      .get<OAuthStateRow>(state);

    if (!stateRecord) {
      return redirectToSettings(req, { oauth_error: "Invalid or expired OAuth state", platform: PLATFORM });
    }

    const codeVerifier = stateRecord.code_verifier || undefined;
    await db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);

    const connector = getConnector(PLATFORM);
    const tokens = await connector.handleCallback(code, state, codeVerifier);
    const accountResult = await connector.getAccountInfo(tokens.accessToken);
    const accountInfo = accountResult.data;

    const encryptedAccessToken = encryptToken(tokens.accessToken);
    const encryptedRefreshToken = tokens.refreshToken
      ? encryptToken(tokens.refreshToken)
      : null;
    const tokenExpiry = tokens.expiresAt ? new Date(tokens.expiresAt).toISOString() : null;
    const configJson = JSON.stringify({
      accountId: accountInfo?.id || "",
      accountName: accountInfo?.name || "",
      ...accountInfo?.config,
    });

    const existing = await db
      .prepare(
        `
      SELECT id FROM tenant_integrations WHERE tenant_id = ? AND platform = 'threads' LIMIT 1
    `
      )
      .get<{ id: string }>(stateRecord.tenant_id);

    let integrationId: string;
    if (existing) {
      integrationId = existing.id;
      await db
        .prepare(
          `
        UPDATE tenant_integrations
        SET status = 'active', access_token = ?, refresh_token = ?, token_expiry = ?, config = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
        )
        .run(
          encryptedAccessToken,
          encryptedRefreshToken,
          tokenExpiry,
          configJson,
          integrationId
        );
    } else {
      integrationId = genId("int");
      await db
        .prepare(
          `
        INSERT INTO tenant_integrations
        (id, tenant_id, platform, status, access_token, refresh_token, token_expiry, config, connected_at)
        VALUES (?, ?, 'threads', 'active', ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `
        )
        .run(
          integrationId,
          stateRecord.tenant_id,
          encryptedAccessToken,
          encryptedRefreshToken,
          tokenExpiry,
          configJson
        );
    }

    eventBus.emit("integration.connected", {
      tenantId: stateRecord.tenant_id,
      platform: PLATFORM,
      integrationId,
      accountName: accountInfo?.name,
    });

    return redirectToSettings(req, { connected: PLATFORM });
  } catch (err) {
    logger.error("[Threads OAuth] Callback failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return redirectToSettings(req, {
      oauth_error: "Threads connection failed",
      platform: PLATFORM,
    });
  }
}
