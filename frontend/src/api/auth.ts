import { apiClient } from '@/api/client';
import type { LoginRequest, RegisterRequest, TokenResponse, UserOut } from '@/types/api';

export async function loginApi(payload: LoginRequest): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/auth/login', payload);
  return data;
}

export async function registerApi(payload: RegisterRequest): Promise<UserOut> {
  const { data } = await apiClient.post<UserOut>('/auth/register', payload);
  return data;
}

export async function getMeApi(): Promise<UserOut> {
  const { data } = await apiClient.get<UserOut>('/auth/me');
  return data;
}

export async function getHealthApi(): Promise<Record<string, string>> {
  const { data } = await apiClient.get<Record<string, string>>('/health');
  return data;
}
