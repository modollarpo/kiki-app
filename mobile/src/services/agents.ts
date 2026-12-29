// Agents Service
import apiClient from './api';
import { Agent, AgentStatus, AgentAction } from '../shared/types';
import { AgentRow, AgentActionRow, mapAgent, mapAgentAction } from './mappers';

interface AgentListResponse {
  agents: AgentRow[];
}

interface AgentDetailResponse {
  agent: AgentRow;
  actions: AgentActionRow[];
  metrics: Record<string, number>;
}

export const getAgents = async (): Promise<Agent[]> => {
  const response = await apiClient.get<AgentListResponse>('/agents');
  return response.agents.map(mapAgent);
};

export const getAgent = async (id: string): Promise<Agent> => {
  const response = await apiClient.get<AgentDetailResponse>(`/agents/${id}`);
  return mapAgent(response.agent);
};

export const updateAgentStatus = async (id: string, status: AgentStatus): Promise<Agent> => {
  const response = await apiClient.patch<{ agent: AgentRow }>(`/agents/${id}`, { status });
  return mapAgent(response.agent);
};

export const updateAgentConfig = async (id: string, config: Record<string, unknown>): Promise<Agent> => {
  const response = await apiClient.patch<{ agent: AgentRow }>(`/agents/${id}`, { config });
  return mapAgent(response.agent);
};

export const getAgentActions = async (agentId: string): Promise<AgentAction[]> => {
  const response = await apiClient.get<AgentDetailResponse>(`/agents/${agentId}`);
  return response.actions.map(mapAgentAction);
};

export const getAgentMetrics = async (id: string): Promise<Record<string, number>> => {
  const response = await apiClient.get<AgentDetailResponse>(`/agents/${id}`);
  return response.metrics;
};

export const runAgent = async (id: string): Promise<{ success: boolean; result?: unknown }> => {
  const response = await apiClient.post<{ result: unknown }>(`/agents/${id}/run`);
  return { success: true, result: response.result };
};

export const createAgent = async (data: { name: string; type: string; config?: Record<string, unknown> }): Promise<Agent> => {
  const response = await apiClient.post<{ agent: AgentRow }>('/agents', data);
  return mapAgent(response.agent);
};

export const deleteAgent = async (id: string): Promise<void> => {
  await apiClient.delete(`/agents/${id}`);
};
