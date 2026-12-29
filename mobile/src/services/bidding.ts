// Bidding Service - bid proposals awaiting approval
import apiClient from './api';

export type BidStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface BidProposal {
  id: string;
  campaignId: string;
  campaignName: string;
  platform: string;
  currentBid: number;
  suggestedBid: number;
  changePercent: number;
  reason: string;
  confidence: number;
  status: BidStatus;
  campaignRoas: number;
  campaignSpend: number;
  createdAt: string;
}

export const getBids = async (status: BidStatus | 'all' = 'pending'): Promise<BidProposal[]> => {
  const response = await apiClient.get<{ bids: BidProposal[] }>('/bidding', { status });
  return response.bids;
};

export const resolveBid = async (
  bidId: string,
  resolution: 'approved' | 'rejected'
): Promise<{ id: string; status: 'approved' | 'rejected' }> => {
  const response = await apiClient.post<{ bid: { id: string; status: 'approved' | 'rejected' } }>(
    `/bidding/${bidId}`,
    { resolution }
  );
  return response.bid;
};
