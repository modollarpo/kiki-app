// GET /api/mobile/v1/wallet
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { getDb } from '@/lib/db';
import { requireMobileAuth } from '@/lib/mobile/auth';

interface WalletRow {
  id: string;
  balance: number;
  currency: string;
}

interface WalletTxRow {
  id: string;
  type: string;
  amount: number;
  description: string;
  status: string;
  created_at: string;
}

interface WalletStatsRow {
  total_credits: number | null;
  total_debits: number | null;
  transaction_count: number;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireMobileAuth(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const db = await getDb();

    const wallet = await db
      .prepare('SELECT id, balance, currency FROM wallets WHERE tenant_id = ?')
      .get<WalletRow>(auth.tenantId);

    if (!wallet) {
      return NextResponse.json(
        { ok: false, error: 'Wallet not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // wallets.balance and wallet_transactions.amount are stored in dollars
    // (the same unit the web ledger uses), so no unit conversion here.
    const transactions = await db
      .prepare(`
        SELECT id, type, amount, description, status, created_at
        FROM wallet_transactions
        WHERE wallet_id = ?
        ORDER BY created_at DESC
        LIMIT 20
      `)
      .all<WalletTxRow>(wallet.id);

    // Debits are ad spend ('debit') and withdrawals ('withdrawal').
    const stats =
      (await db
        .prepare(`
          SELECT
            SUM(CASE WHEN type = 'credit' THEN amount ELSE 0 END) AS total_credits,
            SUM(CASE WHEN type IN ('debit', 'withdrawal') THEN amount ELSE 0 END) AS total_debits,
            COUNT(*) AS transaction_count
          FROM wallet_transactions
          WHERE wallet_id = ? AND created_at >= date('now', 'start of month')
        `)
        .get<WalletStatsRow>(wallet.id)) ?? { total_credits: 0, total_debits: 0, transaction_count: 0 };

    return NextResponse.json({
      ok: true,
      data: {
        wallet: {
          id: wallet.id,
          balance: wallet.balance,
          currency: wallet.currency,
        },
        transactions,
        // Stored payment methods are not modelled server-side yet; card top-ups
        // go through Stripe Checkout, so the list is intentionally empty.
        paymentMethods: [],
        stats: {
          creditsThisMonth: stats.total_credits ?? 0,
          debitsThisMonth: stats.total_debits ?? 0,
          transactionCount: stats.transaction_count ?? 0,
        },
      },
    });
  } catch (error) {
    logger.error('Get wallet error:', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { ok: false, error: 'Failed to fetch wallet', code: 'FETCH_FAILED' },
      { status: 500 }
    );
  }
}
