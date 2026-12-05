import { apiClient } from '@/api/client';
import type { UserCreate, UserOut, UserUpdate } from '@/types/api';

export async function listUsersApi(): Promise<UserOut[]> {
  const { data } = await apiClient.get<UserOut[]>('/users');
  return data;
}

export async function createUserApi(payload: UserCreate): Promise<UserOut> {
  const { data } = await apiClient.post<UserOut>('/users', payload);
  return data;
}

export async function updateUserApi(userId: string, payload: UserUpdate): Promise<UserOut> {
  const { data } = await apiClient.patch<UserOut>(`/users/${userId}`, payload);
  return data;
}
