// GET  /api/mobile/v1/campaigns — paginated campaign list for the tenant
// POST /api/mobile/v1/campaigns — create a campaign
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface CampaignMobileRow {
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
  start_date: string | null;
  end_date: string | null;
  auto_pause: number;
  smart_bidding: number;
  created_at: string;
  updated_at: string;
}

interface CountRow {
  total: number;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { searchParams } = request.nextUrl;
    const page = Math.max(parseInt(searchParams.get('page') ?? '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') ?? '20', 10) || 20, 1), 100);
    const status = searchParams.get('status');

    const filters = status ? 'tenant_id = ? AND status = ?' : 'tenant_id = ?';
    const filterParams: string[] = status ? [auth.tenantId, status] : [auth.tenantId];

    const db = await getDb();
    const campaigns = await db
      .prepare(`
        SELECT c.*,
          CASE WHEN c.spend > 0 THEN c.revenue / c.spend ELSE 0 END AS roas,
          CASE WHEN c.conversions > 0 THEN c.spend / c.conversions ELSE 0 END AS cpa
        FROM campaigns c
        WHERE ${filters}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `)
      .all<CampaignMobileRow>(...filterParams, limit, (page - 1) * limit);

    const count = await db
      .prepare(`SELECT COUNT(*) AS total FROM campaigns WHERE ${filters}`)
      .get<CountRow>(...filterParams);
    const total = count?.total ?? 0;

    return NextResponse.json({
      ok: true,
      data: {
        campaigns,
        pagination: {
          page,
          limit,
          total,
          hasMore: page * limit < total,
        },
      },
    });
  } catch (error) {
    logger.error('List campaigns error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to fetch campaigns', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const body = await request.json();
    const { 
      name, 
      description, 
      platform, 
      budget, 
      targetRoas, 
      targetCpa,
      startDate,
      endDate,
      dailyBudget,
      autoPause = true,
      smartBidding = true,
    } = body;

    // Validation
    if (!name || !platform) {
      return NextResponse.json(
        { ok: false, error: 'Name and platform are required', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const validPlatforms = ['meta', 'google', 'tiktok', 'snap', 'linkedin', 'pinterest'];
    if (!validPlatforms.includes(platform)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid platform', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Check budget limits
    const wallet = await db.prepare('SELECT balance FROM wallets WHERE tenant_id = ?').get(auth.tenantId) as { balance: number } | undefined;
    if (wallet && budget && budget > wallet.balance) {
      return NextResponse.json(
        { ok: false, error: 'Insufficient wallet balance', code: 'INSUFFICIENT_BALANCE' },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.prepare(`
      INSERT INTO campaigns (
        id, tenant_id, name, description, platform, status,
        budget, target_roas, target_cpa, daily_budget,
        start_date, end_date, auto_pause, smart_bidding,
        spend, revenue, conversions, impressions, clicks,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)
    `).run(
      id,
      auth.tenantId,
      name,
      description || '',
      platform,
      budget ?? 1000,
      targetRoas ?? 4.0,
      targetCpa ?? 0,
      dailyBudget ?? null,
      startDate ?? null,
      endDate ?? null,
      autoPause ? 1 : 0,
      smartBidding ? 1 : 0,
      now,
      now
    );

    // Log creation
    await db.prepare(`
      INSERT INTO agent_actions (id, tenant_id, agent_type, action_type, details, created_at)
      VALUES (?, ?, 'campaign', 'created', ?, ?)
    `).run(crypto.randomUUID(), auth.tenantId, JSON.stringify({ campaignId: id, name }), now);

    // Return created campaign
    const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ?').get<CampaignMobileRow>(id);

    return NextResponse.json({
      ok: true,
      data: { campaign },
    }, { status: 201 });
  } catch (error) {
    logger.error('Create campaign error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to create campaign', code: 'CREATE_FAILED' },
      { status: 500 }
    );
  }
}