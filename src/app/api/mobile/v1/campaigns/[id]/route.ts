// GET /api/mobile/v1/campaigns/[id]
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface CampaignDetailRow {
  id: string;
  tenant_id: string;
  name: string;
  platform: string;
  status: string;
  budget: number;
  spend: number;
  revenue: number;
  roas: number;
  conversions: number;
  clicks: number;
  impressions: number;
  cpa: number;
  ctr: number;
  start_date: string | null;
  end_date: string | null;
  auto_pause: number;
  smart_bidding: number;
  created_at: string;
  updated_at: string;
}

interface CampaignPerfRow {
  date: string;
  spend: number;
  revenue: number;
  conversions: number;
  impressions: number;
  clicks: number;
}

interface SignalRow {
  id: string;
  tenant_id: string;
  campaign_id?: string;
  platform: string;
  event_type: string;
  value: number;
  created_at: string;
}

interface BidChangeRow {
  id: string;
  campaign_id: string;
  old_bid: number;
  new_bid: number;
  reason: string;
  status: string;
  created_at: number;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { id } = await params;
    const db = await getDb();

    const campaign = await db.prepare(`
      SELECT c.*, 
        CASE WHEN c.spend > 0 THEN c.revenue / c.spend ELSE 0 END as roas,
        CASE WHEN c.conversions > 0 THEN c.spend / c.conversions ELSE 0 END as cpa,
        CASE WHEN c.impressions > 0 THEN (CAST(c.clicks AS REAL) / c.impressions) * 100 ELSE 0 END as ctr
      FROM campaigns c
      WHERE c.id = ? AND c.tenant_id = ?
    `).get<CampaignDetailRow>(id, auth.tenantId);

    if (!campaign) {
      return NextResponse.json(
        { ok: false, error: 'Campaign not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Daily performance is derived from this campaign's signals: the campaigns
    // table holds lifetime totals only, so there is no per-day spend series yet.
    const performance = await db.prepare(`
      SELECT
        substr(created_at, 1, 10) AS date,
        0 AS spend,
        SUM(value) AS revenue,
        COUNT(*) AS conversions,
        0 AS impressions,
        0 AS clicks
      FROM signals
      WHERE tenant_id = ? AND campaign_id = ? AND created_at >= date('now', '-30 days')
      GROUP BY substr(created_at, 1, 10)
      ORDER BY date
    `).all<CampaignPerfRow>(auth.tenantId, id);

    const signals = await db.prepare(`
      SELECT * FROM signals
      WHERE tenant_id = ? AND campaign_id = ?
      ORDER BY created_at DESC
      LIMIT 50
    `).all<SignalRow>(auth.tenantId, id);

    // Bid history comes from bid proposals (bid_approvals), scoped to the tenant.
    const bidHistory = await db.prepare(`
      SELECT id, campaign_id, current_bid AS old_bid, new_bid, reason, status, created_at
      FROM bid_approvals
      WHERE tenant_id = ? AND campaign_id = ?
      ORDER BY created_at DESC
      LIMIT 20
    `).all<BidChangeRow>(auth.tenantId, id);

    return NextResponse.json({
      ok: true,
      data: {
        campaign: {
          ...campaign,
          roas: parseFloat(campaign.roas?.toFixed(2) || '0'),
          cpa: parseFloat(campaign.cpa?.toFixed(2) || '0'),
          ctr: parseFloat(campaign.ctr?.toFixed(2) || '0'),
        },
        performance: performance.map(p => ({
          ...p,
          roas: p.spend > 0 ? parseFloat((p.revenue / p.spend).toFixed(2)) : 0,
          cpa: p.conversions > 0 ? parseFloat((p.spend / p.conversions).toFixed(2)) : 0,
        })),
        signals,
        bidHistory,
      },
    });
  } catch (error) {
    logger.error('Get campaign error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to fetch campaign', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}

// Statuses a client may set. 'completed' and 'rejected' are set by the platform.
const CLIENT_STATUSES = ['active', 'paused', 'draft'];

function errorResponse(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ ok: false, error, code }, { status });
}

// PATCH /api/mobile/v1/campaigns/[id] — update name, status, budget or targetRoas
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { id } = await params;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return errorResponse(400, 'Invalid JSON body', 'INVALID_INPUT');

    const updates: string[] = [];
    const values: (string | number)[] = [];

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return errorResponse(400, 'name must be a non-empty string', 'VALIDATION_ERROR');
      }
      updates.push('name = ?');
      values.push(body.name.trim().slice(0, 200));
    }
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !CLIENT_STATUSES.includes(body.status)) {
        return errorResponse(400, 'status must be active, paused or draft', 'VALIDATION_ERROR');
      }
      updates.push('status = ?');
      values.push(body.status);
    }
    if (body.budget !== undefined) {
      if (typeof body.budget !== 'number' || !Number.isFinite(body.budget) || body.budget <= 0) {
        return errorResponse(400, 'budget must be a positive number', 'VALIDATION_ERROR');
      }
      updates.push('budget = ?');
      values.push(body.budget);
    }
    if (body.targetRoas !== undefined) {
      if (typeof body.targetRoas !== 'number' || !Number.isFinite(body.targetRoas) || body.targetRoas <= 0) {
        return errorResponse(400, 'targetRoas must be a positive number', 'VALIDATION_ERROR');
      }
      updates.push('target_roas = ?');
      values.push(body.targetRoas);
    }
    if (updates.length === 0) return errorResponse(400, 'No updatable fields provided', 'NO_UPDATES');

    const db = await getDb();
    const existing = await db
      .prepare('SELECT id FROM campaigns WHERE id = ? AND tenant_id = ?')
      .get<{ id: string }>(id, auth.tenantId);
    if (!existing) return errorResponse(404, 'Campaign not found', 'NOT_FOUND');

    await db
      .prepare(`UPDATE campaigns SET ${updates.join(', ')}, updated_at = ? WHERE id = ? AND tenant_id = ?`)
      .run(...values, new Date().toISOString(), id, auth.tenantId);

    const campaign = await db
      .prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?')
      .get(id, auth.tenantId);
    return NextResponse.json({ ok: true, data: { campaign } });
  } catch (error) {
    logger.error('Update campaign error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to update campaign', code: 'UPDATE_FAILED' },
      { status: 500 }
    );
  }
}

// DELETE /api/mobile/v1/campaigns/[id] — only drafts/paused campaigns that never spent
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { id } = await params;
    const db = await getDb();
    const campaign = await db
      .prepare('SELECT status, spend FROM campaigns WHERE id = ? AND tenant_id = ?')
      .get<{ status: string; spend: number }>(id, auth.tenantId);
    if (!campaign) return errorResponse(404, 'Campaign not found', 'NOT_FOUND');
    if (!['draft', 'paused'].includes(campaign.status) || Number(campaign.spend) > 0) {
      return errorResponse(409, 'Only draft or paused campaigns with no spend can be deleted', 'NOT_DELETABLE');
    }

    await db.prepare('DELETE FROM campaigns WHERE id = ? AND tenant_id = ?').run(id, auth.tenantId);
    return NextResponse.json({ ok: true, data: { deleted: true } });
  } catch (error) {
    logger.error('Delete campaign error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to delete campaign', code: 'DELETE_FAILED' },
      { status: 500 }
    );
  }
}