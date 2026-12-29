// GET  /api/mobile/v1/wallet/transactions — recent wallet ledger entries
// POST /api/mobile/v1/wallet/transactions — add funds (Stripe Checkout) or withdraw
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';
import { createTopUpCheckoutSession, withdrawFromWallet } from '@/lib/wallet';

const MAX_AMOUNT = 1_000_000;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_:-]{8,128}$/;

interface WalletRow {
  id: string;
}

interface TxRow {
  id: string;
  type: string;
  amount: number;
  description: string;
  status: string;
  created_at: string;
}

function errorResponse(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ ok: false, error, code }, { status });
}

// Positive, finite, at most two decimal places, within the single-transaction cap.
function isValidAmount(amount: unknown): amount is number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return false;
  if (amount <= 0 || amount > MAX_AMOUNT) return false;
  return Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const requested = parseInt(request.nextUrl.searchParams.get('limit') ?? '20', 10);
    const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 100) : 20;

    const db = await getDb();
    const wallet = await db.prepare('SELECT id FROM wallets WHERE tenant_id = ?').get<WalletRow>(auth.tenantId);
    if (!wallet) return errorResponse(404, 'Wallet not found', 'NOT_FOUND');

    const rows = await db
      .prepare(`
        SELECT id, type, amount, description, status, created_at
        FROM wallet_transactions
        WHERE wallet_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `)
      .all<TxRow>(wallet.id, limit);

    return NextResponse.json({ ok: true, data: { items: rows } });
  } catch (error) {
    logger.error('Get wallet transactions error:', { error: error instanceof Error ? error.message : String(error) });
    return errorResponse(500, 'Failed to fetch transactions', 'FETCH_FAILED');
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return errorResponse(400, 'Invalid JSON body', 'INVALID_INPUT');

    const { type, amount } = body;
    if (type !== 'credit' && type !== 'withdrawal') {
      return errorResponse(400, 'type must be "credit" or "withdrawal"', 'VALIDATION_ERROR');
    }
    if (!isValidAmount(amount)) {
      return errorResponse(400, 'amount must be a positive number up to 1,000,000 with at most 2 decimals', 'VALIDATION_ERROR');
    }

    if (type === 'credit') {
      // Funds are credited only after Stripe confirms payment (webhook), never
      // on the client's word. The client completes payment at checkoutUrl.
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin;
      const session = await createTopUpCheckoutSession(auth.tenantId, amount, baseUrl);
      if (!session.success) {
        const notConfigured = session.error === 'Stripe is not configured';
        return errorResponse(
          notConfigured ? 503 : 400,
          session.error ?? 'Top-up could not be started',
          notConfigured ? 'SERVICE_NOT_CONFIGURED' : 'TOPUP_FAILED'
        );
      }
      return NextResponse.json(
        { ok: true, data: { checkoutUrl: session.url, amount, status: 'pending' } },
        { status: 202 }
      );
    }

    const idempotencyKey = request.headers.get('idempotency-key') ?? '';
    if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
      return errorResponse(
        400,
        'Idempotency-Key header (8–128 chars: letters, digits, _ : -) is required for withdrawals',
        'IDEMPOTENCY_KEY_REQUIRED'
      );
    }

    const destination = typeof body.destination === 'string' ? body.destination : '';
    const description = typeof body.description === 'string' && body.description.trim()
      ? body.description.trim().slice(0, 200)
      : 'Mobile withdrawal';

    const result = await withdrawFromWallet(auth.tenantId, amount, destination, description, idempotencyKey);

    if (result.success && result.code === 'ALREADY_APPLIED') {
      return NextResponse.json({ ok: true, data: { idempotent: true, status: 'settled' } }, { status: 200 });
    }

    if (!result.success) {
      switch (result.code) {
        case 'ALREADY_APPLIED':
          return errorResponse(409, 'This withdrawal request was already processed', 'ALREADY_APPLIED');
        case 'IN_PROGRESS':
          return errorResponse(409, 'A withdrawal with this key is still in progress', 'IN_PROGRESS');
        case 'INSUFFICIENT_FUNDS':
          return errorResponse(400, 'Insufficient balance', 'INSUFFICIENT_FUNDS');
        case 'WALLET_NOT_FOUND':
          return errorResponse(404, 'Wallet not found', 'NOT_FOUND');
        case 'SERVICE_NOT_CONFIGURED':
          return errorResponse(503, result.error ?? 'Withdrawals are not configured', 'SERVICE_NOT_CONFIGURED');
        default:
          return errorResponse(422, result.error ?? 'Withdrawal failed', 'WITHDRAWAL_FAILED');
      }
    }

    return NextResponse.json(
      {
        ok: true,
        data: {
          transaction: {
            type: 'withdrawal',
            amount,
            currency: 'USD',
            status: 'settled',
            description,
            transferId: result.transferId ?? null,
            createdAt: new Date().toISOString(),
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('Wallet transaction error:', { error: error instanceof Error ? error.message : String(error) });
    return errorResponse(500, 'Transaction failed', 'TRANSACTION_FAILED');
  }
}
