// GET /api/mobile/v1/bidding?status=pending|approved|rejected|expired|all
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

const STATUSES = ['pending', 'approved', 'rejected', 'expired'];

const BID_SELECT = `
  SELECT b.id, b.campaign_id, b.campaign_name, b.platform, b.current_bid, b.new_bid,
         b.change_percent, b.reason, b.confidence, b.status, b.created_at,
         COALESCE(c.spend, 0) AS campaign_spend,
         CASE WHEN COALESCE(c.spend, 0) > 0 THEN COALESCE(c.revenue, 0) / c.spend ELSE 0 END AS campaign_roas
  FROM bid_approvals b
  LEFT JOIN campaigns c ON c.id = b.campaign_id AND c.tenant_id = b.tenant_id
`;

interface BidApprovalRow {
  id: string;
  campaign_id: string;
  campaign_name: string;
  platform: string;
  current_bid: number;
  new_bid: number;
  change_percent: number;
  reason: string;
  confidence: number;
  status: string;
  created_at: number;
  campaign_spend: number;
  campaign_roas: number;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const status = request.nextUrl.searchParams.get('status') ?? 'pending';
    if (status !== 'all' && !STATUSES.includes(status)) {
      return NextResponse.json(
        { ok: false, error: 'status must be pending, approved, rejected, expired or all', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const rows = status === 'all'
      ? await db.prepare(`${BID_SELECT} WHERE b.tenant_id = ? ORDER BY b.created_at DESC LIMIT 100`)
          .all<BidApprovalRow>(auth.tenantId)
      : await db.prepare(`${BID_SELECT} WHERE b.tenant_id = ? AND b.status = ? ORDER BY b.created_at DESC LIMIT 100`)
          .all<BidApprovalRow>(auth.tenantId, status);

    return NextResponse.json({
      ok: true,
      data: {
        bids: rows.map((r) => ({
          id: r.id,
          campaignId: r.campaign_id,
          campaignName: r.campaign_name,
          platform: r.platform,
          currentBid: r.current_bid,
          suggestedBid: r.new_bid,
          changePercent: r.change_percent,
          reason: r.reason,
          confidence: r.confidence,
          status: r.status,
          campaignRoas: Number(r.campaign_roas),
          campaignSpend: Number(r.campaign_spend),
          createdAt: new Date(Number(r.created_at)).toISOString(),
        })),
      },
    });
  } catch (error) {
    logger.error('List bids error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to fetch bids', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}
