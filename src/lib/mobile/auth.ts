// Mobile API Authentication
import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { getDb } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

// Resolve a signing secret lazily so we can fail loud in production rather
// than silently signing tokens with a well-known development default.
// Resolution order (access):  MOBILE_JWT_SECRET → JWT_SECRET.
// Resolution order (refresh): MOBILE_REFRESH_SECRET → REFRESH_SECRET → JWT_SECRET.
// In non-production, when nothing is configured, a random per-process secret
// is generated — there is no committed, guessable fallback constant.
let devSecretCache: string | null = null;
function devSecret(): string {
  if (!devSecretCache) devSecretCache = crypto.randomBytes(32).toString('hex');
  return devSecretCache;
}

function resolveSecret(
  primary: string | undefined,
  secondary: string | undefined,
  label: string
): Uint8Array {
  const value = primary || secondary || process.env.JWT_SECRET;
  if (!value) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`${label} (or JWT_SECRET) must be set in production`);
    }
    return new TextEncoder().encode(devSecret());
  }
  return new TextEncoder().encode(value);
}

function accessSecret(): Uint8Array {
  return resolveSecret(
    process.env.MOBILE_JWT_SECRET,
    process.env.JWT_SECRET,
    "MOBILE_JWT_SECRET"
  );
}

// Single source of truth for the refresh-token secret. Login and refresh
// MUST resolve to the same secret or refresh tokens can never be verified.
export function refreshSecret(): Uint8Array {
  return resolveSecret(
    process.env.MOBILE_REFRESH_SECRET,
    process.env.REFRESH_SECRET,
    "MOBILE_REFRESH_SECRET"
  );
}

export const REFRESH_ISSUER = 'kiki-mobile';
export const REFRESH_AUDIENCE = 'kiki-api';

export interface MobileAuthPayload {
  sub: string;           // user id
  email: string;
  tenantId: string;
  role: string;
  type: 'access' | 'refresh';
  deviceId?: string;
  iat: number;
  exp: number;
}

export async function signAccessToken(payload: Omit<MobileAuthPayload, 'type' | 'iat' | 'exp'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(accessSecret());
}

export async function signRefreshToken(payload: Omit<MobileAuthPayload, 'type' | 'iat' | 'exp'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(REFRESH_ISSUER)
    .setAudience(REFRESH_AUDIENCE)
    .setExpirationTime('30d')
    .sign(refreshSecret());
}

export async function verifyAccessToken(token: string): Promise<MobileAuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, accessSecret());
    return payload as unknown as MobileAuthPayload;
  } catch {
    // Fall back to web auth token format
    const webPayload = verifyToken(token);
    if (!webPayload) return null;
    return {
      sub: webPayload.sub,
      email: webPayload.email,
      tenantId: webPayload.tenantId,
      role: webPayload.role,
      type: 'access',
      iat: webPayload.iat,
      exp: webPayload.exp,
    };
  }
}

export async function verifyRefreshToken(token: string): Promise<MobileAuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, refreshSecret());
    return payload as unknown as MobileAuthPayload;
  } catch {
    return null;
  }
}

export interface MobileAuthContext {
  userId: string;
  tenantId: string;
  email: string;
  role: string;
  deviceId?: string;
}

export type AuthResult =
  | { ok: true; auth: MobileAuthContext }
  | { ok: false; response: Response };

export async function requireMobileAuth(request: NextRequest): Promise<AuthResult> {
  const authHeader = request.headers.get('authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ ok: false, error: 'Authorization header required', code: 'UNAUTHORIZED' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    };
  }

  const token = authHeader.slice(7);
  const payload = await verifyAccessToken(token);
  
  if (!payload || payload.type !== 'access') {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ ok: false, error: 'Invalid or expired token', code: 'INVALID_TOKEN' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    };
  }

  // Verify user still exists and is active
  const db = await getDb();
  const user = await db.prepare('SELECT id, status FROM users WHERE id = ?').get(payload.sub);
  
  if (!user || user.status !== 'active') {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ ok: false, error: 'User not found or inactive', code: 'USER_INACTIVE' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    };
  }

  return {
    ok: true,
    auth: {
      userId: payload.sub,
      tenantId: payload.tenantId,
      email: payload.email,
      role: payload.role,
      deviceId: payload.deviceId,
    }
  };
}

export async function optionalMobileAuth(request: NextRequest): Promise<MobileAuthContext | null> {
  const authHeader = request.headers.get('authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7);
  const payload = await verifyAccessToken(token);
  
  if (!payload || payload.type !== 'access') {
    return null;
  }

  return {
    userId: payload.sub,
    tenantId: payload.tenantId,
    email: payload.email,
    role: payload.role,
    deviceId: payload.deviceId,
  };
}

// Device registration
export async function registerDevice(
  userId: string,
  tenantId: string,
  deviceId: string,
  platform: string,
  appVersion: string,
  pushToken?: string
) {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.prepare(`
    INSERT INTO user_devices (user_id, tenant_id, device_id, platform, app_version, push_token, last_active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET
      user_id = excluded.user_id,
      tenant_id = excluded.tenant_id,
      platform = excluded.platform,
      app_version = excluded.app_version,
      push_token = COALESCE(excluded.push_token, user_devices.push_token),
      last_active = excluded.last_active
  `).run(userId, tenantId, deviceId, platform, appVersion, pushToken || null, now);
}

export async function updateDeviceLastActive(deviceId: string, tenantId: string) {
  const db = await getDb();
  await db.prepare(
    "UPDATE user_devices SET last_active = ? WHERE device_id = ? AND tenant_id = ?"
  ).run(new Date().toISOString(), deviceId, tenantId);
}