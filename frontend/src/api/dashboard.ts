import { apiClient } from '@/api/client';
import type { DashboardStatsOut } from '@/types/api';

export async function getDashboardStatsApi(): Promise<DashboardStatsOut> {
  const { data } = await apiClient.get<DashboardStatsOut>('/dashboard/stats');
  return data;
}
