// POST /api/mobile/v1/auth/change-password — { currentPassword, newPassword }
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { rateLimitResponse } from '@/lib/rate-limit';
import { checkRateLimitDistributed } from '@/lib/rate-limit-redis';
import { requireMobileAuth } from '@/lib/mobile/auth';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function errorResponse(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ ok: false, error, code }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    // Limits guessing of the current password by a stolen access token.
    const rl = await checkRateLimitDistributed(`mobile-change-password:${auth.userId}`, {
      maxRequests: 5,
      windowMs: 15 * 60_000,
    });
    if (!rl.allowed) return rateLimitResponse(rl);

    const body = (await request.json().catch(() => null)) as
      | { currentPassword?: unknown; newPassword?: unknown }
      | null;
    if (!body || typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string') {
      return errorResponse(400, 'currentPassword and newPassword are required', 'VALIDATION_ERROR');
    }
    const { currentPassword, newPassword } = body;
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      return errorResponse(
        400,
        `newPassword must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`,
        'VALIDATION_ERROR'
      );
    }
    if (newPassword === currentPassword) {
      return errorResponse(400, 'newPassword must differ from currentPassword', 'VALIDATION_ERROR');
    }

    const db = await getDb();
    const user = await db
      .prepare('SELECT id, password FROM users WHERE id = ?')
      .get<{ id: string; password: string }>(auth.userId);
    if (!user || !verifyPassword(currentPassword, user.password)) {
      return errorResponse(401, 'Current password is incorrect', 'INVALID_CREDENTIALS');
    }

    await db
      .prepare('UPDATE users SET password = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(newPassword), new Date().toISOString(), auth.userId);

    return NextResponse.json({ ok: true, data: { changed: true } });
  } catch (error) {
    logger.error('Change password error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to change password', code: 'CHANGE_FAILED' },
      { status: 500 }
    );
  }
}
