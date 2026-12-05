import type { components } from './openapi';

export type UserOut = components['schemas']['UserOut'];
export type UserRole = components['schemas']['UserRole'];
export type UserCreate = components['schemas']['UserCreate'];
export type UserUpdate = components['schemas']['UserUpdate'];

export type LoginRequest = components['schemas']['LoginRequest'];
export type RegisterRequest = components['schemas']['RegisterRequest'];
export type TokenResponse = components['schemas']['TokenResponse'];

export type CaseOut = components['schemas']['CaseOut'];
export type CaseCreate = components['schemas']['CaseCreate'];
export type CaseUpdate = components['schemas']['CaseUpdate'];
export type CaseStatus = components['schemas']['CaseStatus'];
export type CasePriority = components['schemas']['CasePriority'];
export type CaseListResponse = components['schemas']['CaseListResponse'];
export type CaseNoteOut = components['schemas']['CaseNoteOut'];
export type CaseNoteCreate = components['schemas']['CaseNoteCreate'];

export type EvidenceOut = components['schemas']['EvidenceOut'];
export type EvidenceVerifyOut = components['schemas']['EvidenceVerifyOut'];
export type CustodyLogOut = components['schemas']['CustodyLogOut'];
export type CustodyAction = components['schemas']['CustodyAction'];
export type CustodyTransferRequest = components['schemas']['CustodyTransferRequest'];

export type LedgerListResponse = components['schemas']['LedgerListResponse'];
export type LedgerVerifyOut = components['schemas']['LedgerVerifyOut'];

export type AskRequest = components['schemas']['AskRequest'];
export type AskResponse = components['schemas']['AskResponse'];
export type SourceCitationOut = components['schemas']['SourceCitationOut'];
export type SummarizeResponse = components['schemas']['SummarizeResponse'];
export type AIReportOut = components['schemas']['AIReportOut'];

export type DashboardStatsOut = components['schemas']['DashboardStatsOut'];
export type StatusCount = components['schemas']['StatusCount'];
export type PriorityCount = components['schemas']['PriorityCount'];

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  detail?: string;
}
