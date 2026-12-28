// POST /api/mobile/v1/auth/refresh
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createSession } from '@/lib/auth';
import { refreshSecret, REFRESH_ISSUER, REFRESH_AUDIENCE, signRefreshToken } from '@/lib/mobile/auth';
import { jwtVerify } from 'jose';
import { logger } from '@/lib/logger';
import { rateLimitResponse, getClientIp } from '@/lib/rate-limit';
import { checkRateLimitDistributed } from '@/lib/rate-limit-redis';

interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_initials: string;
  role: string;
  tenant_id: string;
  tenant_name: string;
  plan: string;
}

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimitDistributed(`mobile-refresh:${getClientIp(request)}`, {
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitResponse(rl);

    const body = await request.json();
    const { refreshToken } = body;

    if (!refreshToken) {
      return NextResponse.json(
        { ok: false, error: 'Refresh token required', code: 'INVALID_INPUT' },
        { status: 400 }
      );
    }

    const { payload } = await jwtVerify(refreshToken, refreshSecret(), {
      issuer: REFRESH_ISSUER,
      audience: REFRESH_AUDIENCE,
    });

    // An access token signed with a shared secret must never be accepted here.
    if (payload.type !== 'refresh') {
      return NextResponse.json(
        { ok: false, error: 'Invalid or expired refresh token', code: 'TOKEN_EXPIRED' },
        { status: 401 }
      );
    }

    // Verify user still exists and is active (tenant data lives on users).
    const db = await getDb();
    const dbUser = await db
      .prepare('SELECT id, email, name, avatar_initials, role, tenant_id, tenant_name, plan FROM users WHERE id = ? AND tenant_id = ? AND status = ?')
      .get<UserRow>(String(payload.sub), String(payload.tenantId), 'active');

    if (!dbUser) {
      return NextResponse.json(
        { ok: false, error: 'User not found or inactive', code: 'USER_NOT_FOUND' },
        { status: 401 }
      );
    }

    const accessToken = createSession({
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      tenantId: dbUser.tenant_id,
      tenantName: dbUser.tenant_name || '',
      plan: dbUser.plan || 'growth',
      avatarInitials: dbUser.avatar_initials || dbUser.email[0].toUpperCase(),
    });

    const newRefreshToken = await signRefreshToken({
      sub: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      tenantId: dbUser.tenant_id,
    });

    return NextResponse.json({
      ok: true,
      data: {
        token: accessToken,
        refreshToken: newRefreshToken,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      },
    });
  } catch (error) {
    logger.error('mobile/auth/refresh failed', { message: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Invalid or expired refresh token', code: 'TOKEN_EXPIRED' },
      { status: 401 }
    );
  }
}