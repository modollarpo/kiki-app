// POST /api/mobile/v1/bidding/[id] — resolve a bid proposal: { resolution: 'approved' | 'rejected' }
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface PendingBidRow {
  id: string;
  campaign_id: string;
  new_bid: number;
  status: string;
  expires_at: number;
}

function errorResponse(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ ok: false, error, code }, { status });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { id } = await params;
    const body = (await request.json().catch(() => null)) as { resolution?: unknown } | null;
    const resolution = body?.resolution;
    if (resolution !== 'approved' && resolution !== 'rejected') {
      return errorResponse(400, "resolution must be 'approved' or 'rejected'", 'VALIDATION_ERROR');
    }

    const db = await getDb();
    const bid = await db
      .prepare('SELECT id, campaign_id, new_bid, status, expires_at FROM bid_approvals WHERE id = ? AND tenant_id = ?')
      .get<PendingBidRow>(id, auth.tenantId);
    if (!bid) return errorResponse(404, 'Bid not found', 'NOT_FOUND');
    if (bid.status !== 'pending') return errorResponse(409, `Bid already ${bid.status}`, 'ALREADY_RESOLVED');
    if (Number(bid.expires_at) < Date.now()) return errorResponse(409, 'Bid has expired', 'EXPIRED');

    // Claim the proposal first: only the request that flips pending -> resolved
    // may apply the bid, so a double tap cannot change the bid twice.
    const claim = await db
      .prepare(
        "UPDATE bid_approvals SET status = ?, resolved_at = ? WHERE id = ? AND tenant_id = ? AND status = 'pending'"
      )
      .run(resolution, Date.now(), id, auth.tenantId);
    if (claim.changes === 0) return errorResponse(409, 'Bid already resolved', 'ALREADY_RESOLVED');

    if (resolution === 'approved') {
      await db
        .prepare('UPDATE campaigns SET bid = ?, updated_at = ? WHERE id = ? AND tenant_id = ?')
        .run(Number(bid.new_bid), new Date().toISOString(), bid.campaign_id, auth.tenantId);
    }

    return NextResponse.json({ ok: true, data: { bid: { id, status: resolution } } });
  } catch (error) {
    logger.error('Resolve bid error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to resolve bid', code: 'RESOLVE_FAILED' },
      { status: 500 }
    );
  }
}
