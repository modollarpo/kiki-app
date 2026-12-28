// POST /api/mobile/v1/auth/login
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { verifyPassword, createSession } from '@/lib/auth';
import { getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { checkRateLimitDistributed } from '@/lib/rate-limit-redis';
import { verifyTotp, verifyAndConsumeBackupCode } from '@/lib/mfa';
import type { AuthUser } from '@/types';
import { signRefreshToken } from '@/lib/mobile/auth';

interface UserRow {
  id: string;
  email: string;
  password: string;
  name: string;
  role: string;
  tenant_id: string;
  tenant_name: string;
  plan: string;
  avatar_initials: string;
  mfa_enabled?: number;
  mfa_secret?: string | null;
  mfa_backup_codes?: string | null;
}

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimitDistributed(`mobile-login:${getClientIp(request)}`, {
      maxRequests: 10,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitResponse(rl);

    const body = await request.json();
    const { email, password, tenantId, mfaCode, deviceInfo } = body as {
      email?: string;
      password?: string;
      tenantId?: string;
      mfaCode?: string;
      deviceInfo?: {
        deviceId?: string;
        platform?: string;
        appVersion?: string;
        pushToken?: string | null;
      };
    };

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !password) {
      return NextResponse.json(
        { ok: false, error: 'Email and password are required', code: 'INVALID_INPUT' },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Match user against real users schema (tenant info is stored on users).
    const user = tenantId
      ? await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? AND tenant_id = ? AND status = ?')
          .get<UserRow>(normalizedEmail, tenantId, 'active')
      : await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? AND status = ?')
          .get<UserRow>(normalizedEmail, 'active');

    if (!user || !verifyPassword(password, String(user.password || ''))) {
      return NextResponse.json(
        { ok: false, error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' },
        { status: 401 }
      );
    }

    // Enforce MFA for MFA-enabled accounts.
    if (Boolean(user.mfa_enabled)) {
      const code = (mfaCode || '').trim();
      if (!code) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Enter your authenticator code to continue',
            code: 'MFA_REQUIRED',
            mfaRequired: true,
          },
          { status: 401 }
        );
      }

      let verified = false;
      if (user.mfa_secret) {
        verified = verifyTotp(code, String(user.mfa_secret));
      }

      if (!verified) {
        const backup = verifyAndConsumeBackupCode(
          code,
          user.mfa_backup_codes ? String(user.mfa_backup_codes) : null
        );
        if (backup.valid) {
          verified = true;
          await db
            .prepare('UPDATE users SET mfa_backup_codes = ? WHERE id = ?')
            .run(JSON.stringify(backup.remaining), String(user.id));
        }
      }

      if (!verified) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Invalid authenticator code',
            code: 'MFA_INVALID',
            mfaRequired: true,
          },
          { status: 401 }
        );
      }
    }

    const fullName = user.name || normalizedEmail.split('@')[0];
    const nameParts = fullName.trim().split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ');
    const avatarInitials =
      user.avatar_initials ||
      ((firstName[0] || '') + (lastName[0] || '') || normalizedEmail[0]).toUpperCase();

    // Generate tokens using the same session system as web auth.
    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: fullName,
      role: user.role,
      tenantId: user.tenant_id,
      tenantName: user.tenant_name || '',
      plan: user.plan || 'growth',
      avatarInitials,
    };
    const accessToken = createSession(authUser);

    const refreshToken = await signRefreshToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenant_id,
    });

    // Store device info if provided and well-formed.
    if (deviceInfo?.deviceId && deviceInfo?.platform) {
      try {
        await db
          .prepare(`
            INSERT INTO user_devices (user_id, tenant_id, device_id, platform, app_version, push_token, last_active)
            VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(device_id) DO UPDATE SET last_active = CURRENT_TIMESTAMP, push_token = ?
          `)
          .run(
            user.id,
            user.tenant_id,
            deviceInfo.deviceId,
            deviceInfo.platform,
            deviceInfo.appVersion || '1.0.0',
            deviceInfo.pushToken ?? null,
            deviceInfo.pushToken ?? null
          );
      } catch (deviceErr) {
        logger.warn('Mobile login: failed to upsert device info', {
          error: deviceErr instanceof Error ? deviceErr.message : String(deviceErr),
        });
      }
    }

    // Update last_login_at (matches users schema).
    await db
      .prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(user.id);

    return NextResponse.json({
      ok: true,
      data: {
        token: accessToken,
        refreshToken,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        user: {
          id: user.id,
          email: user.email,
          name: fullName,
          firstName,
          lastName,
          role: user.role,
          tenantId: user.tenant_id,
          avatarInitials,
        },
        tenant: {
          id: user.tenant_id,
          name: user.tenant_name || '',
          plan: user.plan || 'growth',
        },
      },
    });
  } catch (error) {
    logger.error('Login error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Login failed', code: 'LOGIN_FAILED' },
      { status: 500 }
    );
  }
}
