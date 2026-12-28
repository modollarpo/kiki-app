// GET /api/mobile/v1/auth/me
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_initials: string;
  role: string;
  tenant_id: string;
  tenant_name: string;
  plan: string;
  status: string;
  created_at: string;
  last_login_at: string | null;
}

interface DeviceRow {
  device_id: string;
  platform: string;
  app_version: string;
  last_active: string;
  push_token: string | null;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;
    const db = await getDb();

    const user = await db
      .prepare(`
        SELECT id, email, name, avatar_initials, role, tenant_id, tenant_name, plan, status, created_at, last_login_at
        FROM users WHERE id = ? AND tenant_id = ?
      `)
      .get<UserRow>(auth.userId, auth.tenantId);

    if (!user) {
      return NextResponse.json(
        { ok: false, error: 'User not found', code: 'USER_NOT_FOUND' },
        { status: 404 }
      );
    }

    const nameParts = (user.name || '').trim().split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ');

    // Get user's active devices (gracefully handle fresh installs before mobile schema init).
    let devices: DeviceRow[] = [];
    try {
      devices = await db
        .prepare(`
          SELECT device_id, platform, app_version, last_active, push_token
          FROM user_devices
          WHERE user_id = ? AND last_active > datetime('now', '-30 days')
        `)
        .all<DeviceRow>(user.id);
    } catch {
      devices = [];
    }

    return NextResponse.json({
      ok: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          firstName,
          lastName,
          avatarInitials: user.avatar_initials,
          role: user.role,
          plan: user.plan,
          status: user.status,
          createdAt: user.created_at,
          lastLoginAt: user.last_login_at,
        },
        tenant: {
          id: user.tenant_id,
          name: user.tenant_name || '',
          plan: user.plan,
          status: user.status,
        },
        devices: devices.map((d) => ({
          deviceId: d.device_id,
          platform: d.platform,
          appVersion: d.app_version,
          lastActive: d.last_active,
          hasPushToken: Boolean(d.push_token),
        })),
      },
    });
  } catch (error) {
    logger.error('Get user error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to get user info', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}

const NAME_PART_MAX = 60;

// PATCH /api/mobile/v1/auth/me — update firstName and/or lastName
export async function PATCH(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const body = (await request.json().catch(() => null)) as
      | { firstName?: unknown; lastName?: unknown }
      | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid JSON body', code: 'INVALID_INPUT' }, { status: 400 });
    }

    const db = await getDb();
    const user = await db
      .prepare('SELECT name FROM users WHERE id = ?')
      .get<{ name: string }>(auth.userId);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'User not found', code: 'NOT_FOUND' }, { status: 404 });
    }

    const [currentFirst = '', ...rest] = user.name.split(' ');
    const currentLast = rest.join(' ');
    const firstName = body.firstName === undefined ? currentFirst : body.firstName;
    const lastName = body.lastName === undefined ? currentLast : body.lastName;
    if (typeof firstName !== 'string' || typeof lastName !== 'string') {
      return NextResponse.json({ ok: false, error: 'Names must be strings', code: 'VALIDATION_ERROR' }, { status: 400 });
    }
    const first = firstName.trim();
    const last = lastName.trim();
    if (!first || first.length > NAME_PART_MAX || last.length > NAME_PART_MAX) {
      return NextResponse.json(
        { ok: false, error: `firstName is required; names are at most ${NAME_PART_MAX} characters`, code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const name = [first, last].filter(Boolean).join(' ');
    const initials = `${first[0]}${last[0] ?? ''}`.toUpperCase();
    await db
      .prepare('UPDATE users SET name = ?, avatar_initials = ?, updated_at = ? WHERE id = ?')
      .run(name, initials, new Date().toISOString(), auth.userId);

    return NextResponse.json({ ok: true, data: { user: { firstName: first, lastName: last, name } } });
  } catch (error) {
    logger.error('Update user error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to update user info', code: 'UPDATE_FAILED' },
      { status: 500 }
    );
  }
}
