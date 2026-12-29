// POST /api/mobile/v1/campaigns/[id]/duplicate — copy settings into a new draft
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface SourceCampaignRow {
  name: string;
  description: string | null;
  platform: string;
  budget: number;
  target_roas: number;
  target_cpa: number;
  daily_budget: number | null;
  start_date: string | null;
  end_date: string | null;
  auto_pause: number;
  smart_bidding: number;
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
    const db = await getDb();
    const source = await db
      .prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?')
      .get<SourceCampaignRow>(id, auth.tenantId);
    if (!source) {
      return NextResponse.json({ ok: false, error: 'Campaign not found', code: 'NOT_FOUND' }, { status: 404 });
    }

    const newId = crypto.randomUUID();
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
      newId,
      auth.tenantId,
      `${source.name} (copy)`.slice(0, 200),
      source.description ?? '',
      source.platform,
      source.budget,
      source.target_roas,
      source.target_cpa,
      source.daily_budget,
      source.start_date,
      source.end_date,
      source.auto_pause,
      source.smart_bidding,
      now,
      now
    );

    const campaign = await db.prepare('SELECT * FROM campaigns WHERE id = ? AND tenant_id = ?').get(newId, auth.tenantId);
    return NextResponse.json({ ok: true, data: { campaign } }, { status: 201 });
  } catch (error) {
    logger.error('Duplicate campaign error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to duplicate campaign', code: 'DUPLICATE_FAILED' },
      { status: 500 }
    );
  }
}
