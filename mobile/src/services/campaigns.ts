// Campaigns Service
import apiClient from './api';
import { Campaign, CampaignPerformance, CampaignStatus, Platform } from '../shared/types';
import { CampaignRow, PerformanceRow, mapCampaign, mapPerformance } from './mappers';
import { resolveBid } from './bidding';

interface CampaignListParams {
  page?: number;
  limit?: number;
  status?: CampaignStatus[];
  platform?: Platform[];
  searchQuery?: string;
  dateRange?: { start: string; end: string };
}

interface CampaignListResponse {
  items: Campaign[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
}

export interface CampaignSignal {
  id: string;
  platform: string;
  event_type: string;
  value: number;
  created_at: string;
}

interface CampaignDetailResponse {
  campaign: CampaignRow;
  performance: PerformanceRow[];
  signals: CampaignSignal[];
}

// The server filters by a single status only. Platform, search and date filters
// are applied to the returned page here; they are not server-side queries.
export const getCampaigns = async (params: CampaignListParams = {}): Promise<CampaignListResponse> => {
  const response = await apiClient.get<{
    campaigns: CampaignRow[];
    pagination: { page: number; limit: number; total: number; hasMore: boolean };
  }>('/campaigns', {
    page: params.page,
    limit: params.limit,
    status: params.status?.length === 1 ? params.status[0] : undefined,
  });

  let items = response.campaigns.map(mapCampaign);
  if (params.platform?.length) {
    const platforms = params.platform;
    items = items.filter((c) => platforms.includes(c.platform as Platform));
  }
  if (params.searchQuery) {
    const query = params.searchQuery.toLowerCase();
    items = items.filter((c) => c.name.toLowerCase().includes(query));
  }
  if (params.dateRange) {
    const { start, end } = params.dateRange;
    items = items.filter((c) => c.createdAt >= start && c.createdAt <= end);
  }

  return { items, pagination: response.pagination };
};

export const getCampaign = async (id: string): Promise<Campaign> => {
  const response = await apiClient.get<CampaignDetailResponse>(`/campaigns/${id}`);
  return mapCampaign(response.campaign);
};

export const createCampaign = async (data: Partial<Campaign>): Promise<Campaign> => {
  const response = await apiClient.post<{ campaign: CampaignRow }>('/campaigns', data);
  return mapCampaign(response.campaign);
};

export const getCampaignPerformance = async (id: string): Promise<CampaignPerformance[]> => {
  const response = await apiClient.get<CampaignDetailResponse>(`/campaigns/${id}`);
  return response.performance.map(mapPerformance);
};

export const getCampaignSignals = async (id: string): Promise<CampaignSignal[]> => {
  const response = await apiClient.get<CampaignDetailResponse>(`/campaigns/${id}`);
  return response.signals;
};

export const updateCampaign = async (id: string, data: Partial<Campaign>): Promise<Campaign> => {
  const response = await apiClient.patch<{ campaign: CampaignRow }>(`/campaigns/${id}`, {
    name: data.name,
    budget: data.budget,
  });
  return mapCampaign(response.campaign);
};

export const deleteCampaign = async (id: string): Promise<void> => {
  await apiClient.delete(`/campaigns/${id}`);
};

export const approveBid = async (bidId: string): Promise<{ success: boolean }> => {
  await resolveBid(bidId, 'approved');
  return { success: true };
};

export const rejectBid = async (bidId: string): Promise<{ success: boolean }> => {
  await resolveBid(bidId, 'rejected');
  return { success: true };
};

export const duplicateCampaign = async (id: string): Promise<Campaign> => {
  const response = await apiClient.post<{ campaign: CampaignRow }>(`/campaigns/${id}/duplicate`);
  return mapCampaign(response.campaign);
};

const setCampaignStatus = async (id: string, status: 'active' | 'paused'): Promise<Campaign> => {
  const response = await apiClient.patch<{ campaign: CampaignRow }>(`/campaigns/${id}`, { status });
  return mapCampaign(response.campaign);
};

export const pauseCampaign = async (id: string): Promise<Campaign> => setCampaignStatus(id, 'paused');

export const resumeCampaign = async (id: string): Promise<Campaign> => setCampaignStatus(id, 'active');
