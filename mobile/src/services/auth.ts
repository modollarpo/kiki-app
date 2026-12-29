// Auth Service
import apiClient, { unsupported } from './api';
import { LoginRequest, LoginResponse, User } from '../shared/types';

interface MeResponse {
  user: Omit<User, 'tenantId'>;
  tenant: { id: string };
}

export const login = async (credentials: LoginRequest): Promise<LoginResponse> => {
  return apiClient.post<LoginResponse>('/auth/login', credentials);
};

// The server returns new tokens only; the caller keeps the existing user and tenant.
export const refreshToken = async (
  refreshToken: string
): Promise<{ token: string; refreshToken: string }> => {
  return apiClient.post<{ token: string; refreshToken: string }>('/auth/refresh', { refreshToken });
};

// The mobile API is stateless: tokens are discarded on the device, and the
// server has no logout endpoint to call.
export const logout = async (): Promise<void> => {};

export const getCurrentUser = async (): Promise<User> => {
  const me = await apiClient.get<MeResponse>('/auth/me');
  return { ...me.user, tenantId: me.tenant.id };
};

export const updateProfile = async (data: Partial<User>): Promise<User> => {
  await apiClient.patch<unknown>('/auth/me', { firstName: data.firstName, lastName: data.lastName });
  return getCurrentUser();
};

export const changePassword = async (data: { currentPassword: string; newPassword: string }): Promise<void> => {
  await apiClient.post<unknown>('/auth/change-password', data);
};

export const setupBiometric = async (): Promise<{ enabled: boolean }> =>
  unsupported('Biometric setup');

export const verifyBiometric = async (_credential: string): Promise<LoginResponse> =>
  unsupported('Biometric sign-in');
