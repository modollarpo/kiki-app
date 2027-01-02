// ============================================================
// Threads privacy callbacks — deauthorize and data deletion.
//
// Meta/Threads posts a signed_request when a user uninstalls the app or
// requests data deletion. The Threads connector stores the Threads profile id
// in tenant_integrations.config, so we resolve the matching integration,
// revoke its tokens, and (for deletion) remove its profile identifiers.
// ============================================================

import { getDb } from "./db";
import { logger } from "./logger";
import type { MetaSignedRequest } from "./meta-signed-request";

interface IntegrationPrivacyRow {
  id: string;
  tenant_id: string;
  status: string;
  config: string | Record<string, unknown> | null;
}

export interface ThreadsPrivacyResult {
  matched: boolean;
  revoked: number;
  integrationId?: string;
  tenantId?: string;
}

function candidateUserIds(payload: MetaSignedRequest): Set<string> {
  const ids = new Set<string>();
  for (const key of ["user_id", "threads_user_id", "profile_id"] as const) {
    const value = payload[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      ids.add(String(value));
    }
  }
  return ids;
}

function parseConfig(raw: IntegrationPrivacyRow["config"]): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return raw;
}

function configMatches(cfg: Record<string, unknown>, ids: Set<string>): boolean {
  for (const key of ["accountId", "platformUserId", "id", "userId", "threadsUserId"] as const) {
    const value = cfg[key];
    if (value !== undefined && value !== null && ids.has(String(value))) return true;
  }
  return false;
}

/**
 * Revoke Threads integrations belonging to the Meta user in the callback.
 *
 * mode "deauthorize" keeps the account record for audit but clears tokens;
 * mode "delete" additionally removes profile identifiers (right-to-erasure
 * for the social profile data the integration stored).
 */
export async function handleThreadsPrivacyCallback(
  payload: MetaSignedRequest,
  options: { mode: "deauthorize" | "delete"; deletionCode?: string }
): Promise<ThreadsPrivacyResult> {
  const ids = candidateUserIds(payload);
  const db = await getDb();

  const rows = await db
    .prepare(`SELECT id, tenant_id, status, config FROM tenant_integrations WHERE platform = 'threads'`)
    .all<IntegrationPrivacyRow>();

  let revoked = 0;
  let firstId: string | undefined;
  let firstTenant: string | undefined;

  for (const row of rows) {
    const cfg = parseConfig(row.config);
    if (ids.size > 0 && !configMatches(cfg, ids)) continue;

    if (!firstId) {
      firstId = row.id;
      firstTenant = row.tenant_id;
    }

    if (options.mode === "delete") {
      const anonymized = JSON.stringify({
        deletedAt: new Date().toISOString(),
        deletionCode: options.deletionCode || null,
        platform: "threads",
      });
      await db
        .prepare(
          `UPDATE tenant_integrations
             SET status = 'revoked',
                 access_token = '',
                 refresh_token = NULL,
                 token_expiry = NULL,
                 config = ?,
                 updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
        .run(anonymized, row.id);
    } else {
      const retained = JSON.stringify({ ...cfg, deauthorizedAt: new Date().toISOString() });
      await db
        .prepare(
          `UPDATE tenant_integrations
             SET status = 'revoked',
                 access_token = '',
                 refresh_token = NULL,
                 token_expiry = NULL,
                 config = ?,
                 updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
        .run(retained, row.id);
    }

    revoked += 1;
  }

  logger.info("[Threads Privacy] callback processed", {
    mode: options.mode,
    metaUserIdPresent: ids.size > 0,
    revoked,
    integrationId: firstId,
    deletionCode: options.deletionCode,
  });

  return { matched: revoked > 0, revoked, integrationId: firstId, tenantId: firstTenant };
}
