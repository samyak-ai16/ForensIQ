import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type {
  AskResponse,
  CaseOut,
  CustodyLogOut,
  DashboardStatsOut,
  EvidenceOut,
  EvidenceVerifyOut,
  LedgerVerifyOut,
  UserOut,
} from '@/types/api';

export const API_BASE = 'http://localhost:8000/api/v1';

export const DEMO_USERS: Record<'investigator' | 'supervisor' | 'admin', UserOut> = {
  investigator: {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Maya Vance',
    email: 'investigator@forensiq.lab',
    role: 'investigator',
    is_active: true,
    created_at: '2026-12-01T08:00:00Z',
  },
  supervisor: {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Marcus Chen',
    email: 'supervisor@forensiq.lab',
    role: 'supervisor',
    is_active: true,
    created_at: '2026-12-01T08:00:00Z',
  },
  admin: {
    id: '33333333-3333-3333-3333-333333333333',
    name: 'Elena Rostova',
    email: 'admin@forensiq.lab',
    role: 'admin',
    is_active: true,
    created_at: '2026-12-01T08:00:00Z',
  },
};

export const DEMO_CASE: CaseOut = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  case_number: 'FIQ-2026-014',
  title: 'Unauthorized SSH Key Pivot & Vault Archive',
  description: 'Lateral movement from 198.51.100.44.',
  status: 'open',
  priority: 'critical',
  created_by: DEMO_USERS.investigator.id,
  assigned_to: DEMO_USERS.investigator.id,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:30:00Z',
};

export const DEMO_HASH =
  'a3f9c2410b9e7712d44e1098a3f9c2410b9e7712d44e1098a3f9c2410b8e41b0';

export const DEMO_EVIDENCE: EvidenceOut = {
  id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  case_id: DEMO_CASE.id,
  filename: 'auth_gateway.log',
  content_type: 'text/plain',
  size_bytes: 512,
  sha256: DEMO_HASH,
  uploaded_by: DEMO_USERS.investigator.id,
  uploaded_at: '2026-12-01T09:10:00Z',
  extracted_text: 'Accepted publickey for deploy from 198.51.100.44 port 51219',
};

export const DEMO_CUSTODY: CustodyLogOut[] = [
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    evidence_id: DEMO_EVIDENCE.id,
    action: 'upload',
    performed_by: DEMO_USERS.investigator.id,
    details: { filename: DEMO_EVIDENCE.filename, sha256: DEMO_HASH },
    timestamp: '2026-12-01T09:10:00Z',
    prev_hash: '0'.repeat(64),
    entry_hash: 'b'.repeat(64),
  },
];

function userFromAuthHeader(request: Request): UserOut | null {
  const auth = request.headers.get('authorization') || '';
  if (auth.includes('token-admin')) return DEMO_USERS.admin;
  if (auth.includes('token-supervisor')) return DEMO_USERS.supervisor;
  if (auth.includes('token-investigator')) return DEMO_USERS.investigator;
  return null;
}

export const defaultHandlers = [
  http.get(`${API_BASE}/health`, () => HttpResponse.json({ status: 'ok', database: 'ok' })),

  http.post(`${API_BASE}/auth/login`, async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    const matched = Object.values(DEMO_USERS).find((u) => u.email === body.email);
    if (!matched || body.password !== 'ValidPass123!') {
      return HttpResponse.json(
        { error: { code: 'http_401', message: 'Invalid email or password', details: null } },
        { status: 401 },
      );
    }
    return HttpResponse.json({
      access_token: `token-${matched.role}`,
      token_type: 'bearer',
      user: matched,
    });
  }),

  http.get(`${API_BASE}/auth/me`, ({ request }) => {
    const user = userFromAuthHeader(request);
    if (!user) {
      return HttpResponse.json(
        { error: { code: 'http_401', message: 'Invalid or expired authentication credentials' } },
        { status: 401 },
      );
    }
    return HttpResponse.json(user);
  }),

  http.get(`${API_BASE}/dashboard/stats`, () => {
    const stats: DashboardStatsOut = {
      total_cases: 1,
      open_cases: 1,
      critical_cases: 1,
      total_evidence: 1,
      total_custody_entries: 1,
      ledger_valid: true,
      cases_by_status: [
        { status: 'open', count: 1 },
        { status: 'in_review', count: 0 },
        { status: 'closed', count: 0 },
      ],
      cases_by_priority: [
        { priority: 'low', count: 0 },
        { priority: 'medium', count: 0 },
        { priority: 'high', count: 0 },
        { priority: 'critical', count: 1 },
      ],
      recent_cases: [DEMO_CASE],
    };
    return HttpResponse.json(stats);
  }),

  http.get(`${API_BASE}/cases`, () =>
    HttpResponse.json({ items: [DEMO_CASE], total: 1, page: 1, page_size: 10 }),
  ),

  http.get(`${API_BASE}/cases/:caseId`, () => HttpResponse.json(DEMO_CASE)),
  http.get(`${API_BASE}/cases/:caseId/evidence`, () => HttpResponse.json([DEMO_EVIDENCE])),
  http.get(`${API_BASE}/cases/:caseId/notes`, () => HttpResponse.json([])),

  http.post(`${API_BASE}/cases/:caseId/evidence`, () =>
    HttpResponse.json(
      {
        ...DEMO_EVIDENCE,
        id: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        filename: 'captured_logs.txt',
      },
      { status: 201 },
    ),
  ),

  http.get(`${API_BASE}/evidence/:evidenceId`, () => HttpResponse.json(DEMO_EVIDENCE)),
  http.get(`${API_BASE}/evidence/:evidenceId/custody`, () => HttpResponse.json(DEMO_CUSTODY)),

  http.post(`${API_BASE}/evidence/:evidenceId/verify`, () => {
    const res: EvidenceVerifyOut = {
      evidence_id: DEMO_EVIDENCE.id,
      filename: DEMO_EVIDENCE.filename,
      verified: true,
      expected_sha256: DEMO_HASH,
      computed_sha256: DEMO_HASH,
      verified_at: '2026-12-05T10:00:00Z',
    };
    return HttpResponse.json(res);
  }),

  http.post(`${API_BASE}/cases/:caseId/ask`, () => {
    const res: AskResponse = {
      answer: 'SSH publickey access came from 198.51.100.44.',
      sources: [
        {
          source_type: 'evidence',
          source_id: DEMO_EVIDENCE.id,
          snippet: 'Accepted publickey for deploy from 198.51.100.44',
        },
        {
          source_type: 'note',
          source_id: '99999999-9999-9999-9999-999999999999',
          snippet: 'Triage confirmed external pivot.',
        },
      ],
      disclaimer: 'AI assists; hashes decide authenticity.',
    };
    return HttpResponse.json(res);
  }),

  http.get(`${API_BASE}/ledger`, () =>
    HttpResponse.json({ items: DEMO_CUSTODY, total: 1, page: 1, page_size: 25 }),
  ),

  http.get(`${API_BASE}/ledger/verify`, () => {
    const res: LedgerVerifyOut = {
      valid: true,
      checked_entries: 1,
      first_broken_entry_id: null,
      reason: null,
      head_hash: DEMO_CUSTODY[0].entry_hash,
    };
    return HttpResponse.json(res);
  }),

  http.get(`${API_BASE}/users`, () => HttpResponse.json(Object.values(DEMO_USERS))),
];

export const server = setupServer(...defaultHandlers);
