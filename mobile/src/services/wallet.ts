// Wallet Service
import apiClient, { unsupported } from './api';
import { PaymentMethod, Wallet, WalletTransaction, TransactionType, TransactionStatus } from '../shared/types';
import {
  mapWallet,
  mapWalletTransaction,
  WalletTransactionRow,
} from './mappers';

interface TransactionParams {
  page?: number;
  limit?: number;
  type?: TransactionType;
  status?: TransactionStatus;
}

interface WalletResponse {
  wallet: { id: string; balance: number; currency: string };
  transactions: WalletTransactionRow[];
  paymentMethods: PaymentMethod[];
}

interface WithdrawalResponse {
  transaction?: { transferId?: string | null; amount: number; currency: string; status: string; description: string; createdAt: string };
  idempotent?: boolean;
}

const newIdempotencyKey = (): string =>
  `wd-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

export const getWallet = async (): Promise<Wallet> => {
  const response = await apiClient.get<WalletResponse>('/wallet');
  return mapWallet(response.wallet);
};

export const getTransactions = async (params: TransactionParams = {}): Promise<{ items: WalletTransaction[] }> => {
  const response = await apiClient.get<{ items: WalletTransactionRow[] }>('/wallet/transactions', {
    limit: params.limit,
  });
  return { items: response.items.map(mapWalletTransaction) };
};

// Credits are applied only after Stripe confirms payment, so this returns a
// Checkout URL rather than a completed transaction.
export const addFunds = async (
  amount: number,
  _paymentMethodId?: string
): Promise<{ checkoutUrl: string; amount: number; status: 'pending' }> => {
  return apiClient.post<{ checkoutUrl: string; amount: number; status: 'pending' }>(
    '/wallet/transactions',
    { type: 'credit', amount }
  );
};

// `transaction` is null when the server reports an idempotent replay, meaning
// this key was already applied, so the caller must not debit the balance again.
export const withdrawFunds = async (
  amount: number,
  paymentMethodId?: string
): Promise<{ transaction: WalletTransaction | null; amount: number }> => {
  const idempotencyKey = newIdempotencyKey();
  const response = await apiClient.post<WithdrawalResponse>(
    '/wallet/transactions',
    { type: 'withdrawal', amount, destination: paymentMethodId ?? '' },
    { 'Idempotency-Key': idempotencyKey }
  );
  if (!response.transaction) {
    return { transaction: null, amount: 0 };
  }
  return {
    transaction: {
      id: response.transaction.transferId ?? idempotencyKey,
      amount: response.transaction.amount,
      type: 'withdrawal',
      status: response.transaction.status,
      description: response.transaction.description,
      createdAt: response.transaction.createdAt,
    },
    amount: response.transaction.amount,
  };
};

// The server does not model stored payment methods yet and returns an empty list.
export const getPaymentMethods = async (): Promise<PaymentMethod[]> => {
  const response = await apiClient.get<WalletResponse>('/wallet');
  return response.paymentMethods as PaymentMethod[];
};

export const addPaymentMethod = async (_data: unknown): Promise<unknown> =>
  unsupported('Payment methods');

export const removePaymentMethod = async (_id: string): Promise<void> =>
  unsupported('Payment methods');

export const setDefaultPaymentMethod = async (_id: string): Promise<void> =>
  unsupported('Payment methods');

export const getWalletBalance = async (): Promise<{ balance: number }> => {
  const response = await apiClient.get<WalletResponse>('/wallet');
  return { balance: response.wallet.balance };
};
