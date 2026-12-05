import { apiClient } from '@/api/client';
import type { LedgerListResponse, LedgerVerifyOut } from '@/types/api';

export async function listLedgerApi(page = 1, page_size = 25): Promise<LedgerListResponse> {
  const { data } = await apiClient.get<LedgerListResponse>('/ledger', {
    params: { page, page_size },
  });
  return data;
}

export async function verifyLedgerApi(): Promise<LedgerVerifyOut> {
  const { data } = await apiClient.get<LedgerVerifyOut>('/ledger/verify');
  return data;
}
