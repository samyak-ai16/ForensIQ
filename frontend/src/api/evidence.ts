import { apiClient } from '@/api/client';
import type {
  CustodyLogOut,
  CustodyTransferRequest,
  EvidenceOut,
  EvidenceVerifyOut,
} from '@/types/api';

export async function listCaseEvidenceApi(caseId: string): Promise<EvidenceOut[]> {
  const { data } = await apiClient.get<EvidenceOut[]>(`/cases/${caseId}/evidence`);
  return data;
}

export async function uploadEvidenceApi(
  caseId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<EvidenceOut> {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await apiClient.post<EvidenceOut>(`/cases/${caseId}/evidence`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => {
      if (event.total && onProgress) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });
  return data;
}

export async function getEvidenceApi(evidenceId: string): Promise<EvidenceOut> {
  const { data } = await apiClient.get<EvidenceOut>(`/evidence/${evidenceId}`);
  return data;
}

export async function downloadEvidenceBlobApi(evidenceId: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`/evidence/${evidenceId}/download`, {
    responseType: 'blob',
  });
  return data;
}

export async function verifyEvidenceApi(evidenceId: string): Promise<EvidenceVerifyOut> {
  const { data } = await apiClient.post<EvidenceVerifyOut>(`/evidence/${evidenceId}/verify`);
  return data;
}

export async function transferCustodyApi(
  evidenceId: string,
  payload: CustodyTransferRequest,
): Promise<CustodyLogOut> {
  const { data } = await apiClient.post<CustodyLogOut>(
    `/evidence/${evidenceId}/transfer`,
    payload,
  );
  return data;
}

export async function getEvidenceCustodyApi(evidenceId: string): Promise<CustodyLogOut[]> {
  const { data } = await apiClient.get<CustodyLogOut[]>(`/evidence/${evidenceId}/custody`);
  return data;
}
