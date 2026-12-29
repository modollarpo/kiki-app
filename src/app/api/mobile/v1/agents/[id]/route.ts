// GET /api/mobile/v1/agents/[id]
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface AgentRow {
  id: string;
  tenant_id: string;
  type: string;
  config: string;
}

interface AgentActionRow {
  id: string;
  agent_id: string;
  agent_type: string;
  action_type: string;
  details: string | null;
  status: string;
  created_at: string;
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

    const agent = await db.prepare(`
      SELECT * FROM agents WHERE id = ? AND tenant_id = ?
    `).get<AgentRow>(id, auth.tenantId);

    if (!agent) {
      return NextResponse.json(
        { ok: false, error: 'Agent not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Get recent actions
    const actions = await db.prepare(`
      SELECT * FROM agent_actions
      WHERE agent_id = ?
      ORDER BY created_at DESC
      LIMIT 50
    `).all<AgentActionRow>(id);

    // Get 30-day metrics
    const metrics = await db.prepare(`
      SELECT 
        COUNT(*) as total_actions,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        AVG(duration_ms) as avg_duration
      FROM agent_actions
      WHERE agent_id = ? AND created_at >= date('now', '-30 days')
    `).get<{ total_actions: number; completed: number; failed: number; avg_duration: number | null }>(id) ?? { total_actions: 0, completed: 0, failed: 0, avg_duration: null };

    // Get daily activity for chart
    const dailyActivity = await db.prepare(`
      SELECT 
        date(created_at) as date,
        COUNT(*) as actions,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
      FROM agent_actions
      WHERE agent_id = ? AND created_at >= date('now', '-30 days')
      GROUP BY date(created_at)
      ORDER BY date
    `).all<{ date: string; actions: number; completed: number }>(id);

    return NextResponse.json({
      ok: true,
      data: {
        agent: {
          ...agent,
          config: agent.config ? JSON.parse(agent.config) : {},
        },
        actions,
        metrics: {
          totalActions: metrics.total_actions || 0,
          completed: metrics.completed || 0,
          failed: metrics.failed || 0,
          avgDuration: metrics.avg_duration || 0,
          successRate: metrics.total_actions > 0 ? (metrics.completed / metrics.total_actions) * 100 : 0,
        },
        dailyActivity,
      },
    });
  } catch (error) {
    logger.error('Get agent error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to fetch agent', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}

// PATCH /api/mobile/v1/agents/[id] - Update agent status
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const { id } = await params;
    const body = await request.json();
    const { status, config } = body;

    const db = await getDb();

    const agent = await db.prepare('SELECT * FROM agents WHERE id = ? AND tenant_id = ?').get<AgentRow>(id, auth.tenantId);

    if (!agent) {
      return NextResponse.json(
        { ok: false, error: 'Agent not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    if (status && !['running', 'paused', 'stopped', 'error'].includes(status)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid status', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const updates = [];
    const values = [];

    if (status) {
      updates.push('status = ?');
      values.push(status);
    }

    if (config) {
      updates.push('config = ?');
      values.push(JSON.stringify({ ...JSON.parse(agent.config || '{}'), ...config }));
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'No valid updates', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    values.push(now, id, auth.tenantId);
    await db.prepare(`UPDATE agents SET ${updates.join(', ')}, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(...values);

    // Log action
    await db.prepare(`
      INSERT INTO agent_actions (id, tenant_id, agent_id, agent_type, action_type, details, status, created_at)
      VALUES (?, ?, ?, ?, 'config_update', ?, 'completed', ?)
    `).run(crypto.randomUUID(), auth.tenantId, id, agent.type, JSON.stringify({ status, config }), now);

    const updatedAgent = await db.prepare('SELECT * FROM agents WHERE id = ?').get<AgentRow>(id);

    return NextResponse.json({
      ok: true,
      data: { agent: updatedAgent },
    });
  } catch (error) {
    logger.error('Update agent error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to update agent', code: 'UPDATE_FAILED' },
      { status: 500 }
    );
  }
}

// DELETE /api/mobile/v1/agents/[id] — stop the agent first; running agents cannot be deleted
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
    const agent = await db
      .prepare('SELECT id, status FROM agents WHERE id = ? AND tenant_id = ?')
      .get<{ id: string; status: string }>(id, auth.tenantId);
    if (!agent) {
      return NextResponse.json({ ok: false, error: 'Agent not found', code: 'NOT_FOUND' }, { status: 404 });
    }
    if (agent.status === 'running') {
      return NextResponse.json(
        { ok: false, error: 'Stop the agent before deleting it', code: 'AGENT_RUNNING' },
        { status: 409 }
      );
    }

    await db.prepare('DELETE FROM agents WHERE id = ? AND tenant_id = ?').run(id, auth.tenantId);
    return NextResponse.json({ ok: true, data: { deleted: true } });
  } catch (error) {
    logger.error('Delete agent error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to delete agent', code: 'DELETE_FAILED' },
      { status: 500 }
    );
  }
}