// Maps mobile API rows (snake_case, see src/app/api/mobile/v1) to shared client types.
import { Agent, AgentAction, Campaign, CampaignPerformance, Wallet, WalletTransaction, TransactionType } from '../shared/types';

export interface CampaignRow {
  id: string;
  name: string;
  platform: string;
  status: string;
  budget: number;
  spend: number;
  revenue: number;
  conversions: number;
  impressions: number;
  clicks: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface WalletTransactionRow {
  id: string;
  type: string;
  amount: number;
  description: string;
  status: string;
  created_at: string;
}

export interface AgentRow {
  id: string;
  name: string;
  type: string;
  status: string;
  config: string | Record<string, unknown> | null;
}

export interface AgentActionRow {
  id: string;
  action_type: string;
  status: string;
  created_at: string;
}

export interface PerformanceRow {
  date: string;
  revenue: number;
  conversions: number;
  roas: number;
  cpa: number;
}

export const mapCampaign = (row: CampaignRow): Campaign => ({
  id: row.id,
  name: row.name,
  platform: row.platform,
  status: row.status,
  budget: row.budget,
  spend: row.spend,
  revenue: row.revenue,
  conversions: row.conversions,
  impressions: row.impressions,
  clicks: row.clicks,
  startDate: row.start_date ?? undefined,
  endDate: row.end_date ?? undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapWalletTransaction = (row: WalletTransactionRow): WalletTransaction => ({
  id: row.id,
  amount: row.amount,
  type: row.type as TransactionType,
  status: row.status,
  description: row.description,
  createdAt: row.created_at,
});

export const mapWallet = (row: { id: string; balance: number; currency: string }): Wallet => ({
  id: row.id,
  balance: row.balance,
  currency: row.currency,
});

export const mapAgent = (row: AgentRow): Agent => {
  let config: Record<string, unknown> = {};
  if (typeof row.config === 'string') {
    try {
      config = JSON.parse(row.config) as Record<string, unknown>;
    } catch {
      config = {};
    }
  } else if (row.config) {
    config = row.config;
  }
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    status: row.status,
    config,
  };
};

export const mapAgentAction = (row: AgentActionRow): AgentAction => ({
  id: row.id,
  type: row.action_type,
  status: row.status,
  timestamp: row.created_at,
});

export const mapPerformance = (row: PerformanceRow): CampaignPerformance => ({
  date: row.date,
  revenue: row.revenue,
  conversions: row.conversions,
  roas: row.roas,
  cpa: row.cpa,
});
