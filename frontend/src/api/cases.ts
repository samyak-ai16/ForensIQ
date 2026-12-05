import { apiClient } from '@/api/client';
import type {
  CaseCreate,
  CaseListResponse,
  CaseNoteCreate,
  CaseNoteOut,
  CaseOut,
  CasePriority,
  CaseStatus,
  CaseUpdate,
} from '@/types/api';

export interface ListCasesParams {
  status?: CaseStatus;
  priority?: CasePriority;
  search?: string;
  page?: number;
  page_size?: number;
}

export async function listCasesApi(params: ListCasesParams = {}): Promise<CaseListResponse> {
  const { data } = await apiClient.get<CaseListResponse>('/cases', { params });
  return data;
}

export async function getCaseApi(caseId: string): Promise<CaseOut> {
  const { data } = await apiClient.get<CaseOut>(`/cases/${caseId}`);
  return data;
}

export async function createCaseApi(payload: CaseCreate): Promise<CaseOut> {
  const { data } = await apiClient.post<CaseOut>('/cases', payload);
  return data;
}

export async function updateCaseApi(caseId: string, payload: CaseUpdate): Promise<CaseOut> {
  const { data } = await apiClient.patch<CaseOut>(`/cases/${caseId}`, payload);
  return data;
}

export async function listCaseNotesApi(caseId: string): Promise<CaseNoteOut[]> {
  const { data } = await apiClient.get<CaseNoteOut[]>(`/cases/${caseId}/notes`);
  return data;
}

export async function createCaseNoteApi(
  caseId: string,
  payload: CaseNoteCreate,
): Promise<CaseNoteOut> {
  const { data } = await apiClient.post<CaseNoteOut>(`/cases/${caseId}/notes`, payload);
  return data;
}
