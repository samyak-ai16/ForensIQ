import { apiClient } from '@/api/client';
import type { AIReportOut, AskRequest, AskResponse, SummarizeResponse } from '@/types/api';

export async function askCaseApi(caseId: string, payload: AskRequest): Promise<AskResponse> {
  const { data } = await apiClient.post<AskResponse>(`/cases/${caseId}/ask`, payload);
  return data;
}

export async function summarizeCaseApi(caseId: string): Promise<SummarizeResponse> {
  const { data } = await apiClient.post<SummarizeResponse>(`/cases/${caseId}/summarize`);
  return data;
}

export async function generateReportApi(caseId: string): Promise<AIReportOut> {
  const { data } = await apiClient.post<AIReportOut>(`/cases/${caseId}/report`);
  return data;
}

export async function downloadReportPdfApi(caseId: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`/cases/${caseId}/report/download`, {
    responseType: 'blob',
  });
  return data;
}
