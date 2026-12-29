// POST /api/mobile/v1/agents/[id]/run — execute one cycle of a running agent
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { runAgent } from '@/lib/agents';
import { requireMobileAuth } from '@/lib/mobile/auth';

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
    const agent = await db
      .prepare('SELECT id, status FROM agents WHERE id = ? AND tenant_id = ?')
      .get<{ id: string; status: string }>(id, auth.tenantId);
    if (!agent) {
      return NextResponse.json({ ok: false, error: 'Agent not found', code: 'NOT_FOUND' }, { status: 404 });
    }

    const result = await runAgent(id);
    if (!result) {
      return NextResponse.json(
        { ok: false, error: 'Agent must be running to execute a cycle', code: 'AGENT_NOT_RUNNING' },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, data: { result } });
  } catch (error) {
    logger.error('Run agent error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to run agent', code: 'RUN_FAILED' },
      { status: 500 }
    );
  }
}
