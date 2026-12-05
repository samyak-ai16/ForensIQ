# API Reference

Base URL: `/api/v1` · OpenAPI 3.1 spec: [backend/openapi.json](../backend/openapi.json) · Interactive docs: `/api/v1/docs`.

## Error Format & Status Codes

All runtime errors in `backend/app/core/errors.py` share a uniform JSON envelope:

```json
{
  "error": {
    "code": "http_403",
    "message": "Insufficient permissions for this operation",
    "details": null
  }
}
```

> **Code vs OpenAPI Spec Note:** FastAPI auto-generates the default `HTTPValidationError` (`{"detail": [...]}`) schema inside `openapi.json` for `422` responses, while `validation_exception_handler` in `app/core/errors.py` returns `{"error": {"code": "validation_error", "message": "Request validation failed", "details": [...]}}` at runtime.

Common status codes: `400` (bad MIME type), `401` (missing/invalid/expired JWT), `403` (RBAC denial or disabled user), `404` (resource or file missing), `409` (duplicate email or `case_number`), `413` (upload > `MAX_UPLOAD_BYTES`), `422` (Pydantic validation failure), `429` (AI rate limit exceeded), `502`/`503` (LLM provider error or missing `GEMINI_API_KEY` / DB unavailable).

---

## Endpoint Summary

| Method | Path | Role Required | Router |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | `main.py` |
| `POST` | `/api/v1/auth/register` | Public (assigns `investigator`) | `auth.py` |
| `POST` | `/api/v1/auth/login` | Public | `auth.py` |
| `GET` | `/api/v1/auth/me` | Any authenticated | `auth.py` |
| `GET` | `/api/v1/users` | `admin` | `users.py` |
| `POST` | `/api/v1/users` | `admin` | `users.py` |
| `PATCH` | `/api/v1/users/{user_id}` | `admin` | `users.py` |
| `POST` | `/api/v1/cases` | Any authenticated | `cases.py` |
| `GET` | `/api/v1/cases` | Any authenticated (scoped) | `cases.py` |
| `GET` | `/api/v1/cases/{case_id}` | Case creator/assignee or `supervisor`/`admin` | `cases.py` |
| `PATCH` | `/api/v1/cases/{case_id}` | Case creator/assignee or `supervisor`/`admin` | `cases.py` |
| `POST` | `/api/v1/cases/{case_id}/notes` | Case creator/assignee or `supervisor`/`admin` | `cases.py` |
| `GET` | `/api/v1/cases/{case_id}/notes` | Case creator/assignee or `supervisor`/`admin` | `cases.py` |
| `POST` | `/api/v1/cases/{case_id}/evidence` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `GET` | `/api/v1/cases/{case_id}/evidence` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `GET` | `/api/v1/evidence/{evidence_id}` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `GET` | `/api/v1/evidence/{evidence_id}/download` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `POST` | `/api/v1/evidence/{evidence_id}/verify` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `POST` | `/api/v1/evidence/{evidence_id}/transfer` | `supervisor` or `admin` | `evidence.py` |
| `GET` | `/api/v1/evidence/{evidence_id}/custody` | Case creator/assignee or `supervisor`/`admin` | `evidence.py` |
| `GET` | `/api/v1/ledger` | `supervisor` or `admin` | `ledger.py` |
| `GET` | `/api/v1/ledger/verify` | `supervisor` or `admin` | `ledger.py` |
| `POST` | `/api/v1/cases/{case_id}/ask` | Case access + AI rate limit | `ai.py` |
| `POST` | `/api/v1/cases/{case_id}/summarize` | Case access + AI rate limit | `ai.py` |
| `POST` | `/api/v1/cases/{case_id}/report` | Case access + AI rate limit | `ai.py` |
| `GET` | `/api/v1/cases/{case_id}/report/download` | Case creator/assignee or `supervisor`/`admin` | `ai.py` |
| `GET` | `/api/v1/dashboard/stats` | Any authenticated (scoped) | `dashboard.py` |

---

## Health & Auth

### `GET /api/v1/health`
- **Auth:** None · **Responses:** `200`, `503`
```json
{ "status": "ok", "database": "ok" }
```

### `POST /api/v1/auth/register`
- **Auth:** None · **Responses:** `201`, `409`, `422`
- Always assigns `role: "investigator"`.
```json
// Request
{ "name": "Alice Analyst", "email": "alice@forensiq.lab", "password": "StrongPassword123!" }

// 201 Response (UserOut)
{
  "id": "11111111-1111-1111-1111-111111111111",
  "name": "Alice Analyst",
  "email": "alice@forensiq.lab",
  "role": "investigator",
  "is_active": true,
  "created_at": "2026-12-05T08:00:00Z"
}
```

### `POST /api/v1/auth/login`
- **Auth:** None · **Responses:** `200`, `401`, `403` (disabled), `422`
```json
// Request
{ "email": "alice@forensiq.lab", "password": "StrongPassword123!" }

// 200 Response (TokenResponse)
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "user": { "id": "...", "name": "Alice Analyst", "email": "alice@forensiq.lab", "role": "investigator", "is_active": true, "created_at": "..." }
}
```

### `GET /api/v1/auth/me`
- **Auth:** Bearer JWT · **Responses:** `200` (`UserOut`), `401`

---

## Users (Admin Only)

### `GET /api/v1/users`
- **Auth:** `admin` · **Responses:** `200` (`UserOut[]`), `401`, `403`

### `POST /api/v1/users`
- **Auth:** `admin` · **Responses:** `201` (`UserOut`), `401`, `403`, `409`, `422`
```json
{ "name": "Marcus Chen", "email": "supervisor@forensiq.lab", "password": "Supervisor123!", "role": "supervisor" }
```

### `PATCH /api/v1/users/{user_id}`
- **Auth:** `admin` · **Responses:** `200` (`UserOut`), `401`, `403`, `404`, `422`
```json
{ "role": "supervisor", "is_active": false }
```

---

## Cases & Notes

### `POST /api/v1/cases`
- **Auth:** Any authenticated · **Responses:** `201` (`CaseOut`), `401`, `404` (invalid `assigned_to`), `409` (duplicate `case_number`), `422`
- Auto-generates `FIQ-<YEAR>-<HEX6>` if `case_number` is omitted; emits `critical_case_created` n8n event when `priority == "critical"`.
```json
// Request
{ "case_number": "FIQ-2026-014", "title": "SSH Key Pivot", "description": "Triage", "priority": "critical" }

// 201 Response (CaseOut)
{
  "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "case_number": "FIQ-2026-014",
  "title": "SSH Key Pivot",
  "description": "Triage",
  "status": "open",
  "priority": "critical",
  "created_by": "...",
  "assigned_to": "...",
  "created_at": "...",
  "updated_at": "..."
}
```

### `GET /api/v1/cases`
- **Auth:** Any authenticated (investigators see only `created_by` or `assigned_to`) · **Responses:** `200` (`CaseListResponse`), `401`, `422`
- **Query Params:** `status` (`open|in_review|closed`), `priority` (`low|medium|high|critical`), `search`, `page` (>=1, default 1), `page_size` (1–100, default 20).

### `GET /api/v1/cases/{case_id}` & `PATCH /api/v1/cases/{case_id}`
- **Auth:** `get_authorized_case` · **Responses:** `200` (`CaseOut`), `401`, `403`, `404`, `422`
- `PATCH` accepts optional `title`, `description`, `status`, `priority`, `assigned_to`.

### `POST /api/v1/cases/{case_id}/notes` & `GET /api/v1/cases/{case_id}/notes`
- **Auth:** `get_authorized_case` · **Responses:** `201` (`CaseNoteOut`) / `200` (`CaseNoteOut[]`), `401`, `403`, `404`, `422`
- `POST` body: `{"content": "..."}`; indexes note text into `embeddings` (best-effort if `GEMINI_API_KEY` is unset).

---

## Evidence & Custody

### `POST /api/v1/cases/{case_id}/evidence`
- **Auth:** `get_authorized_case` · **Content-Type:** `multipart/form-data` (`file`) · **Responses:** `201` (`EvidenceOut`), `400`, `401`, `403`, `404`, `413`, `422`
- Streams upload in 64 KiB chunks, computes SHA-256, appends `upload` custody entry, extracts text for `.txt`/`.log`/`.csv`/`.json`/`.pdf`, and indexes chunks.

### `GET /api/v1/cases/{case_id}/evidence`
- **Auth:** `get_authorized_case` · **Responses:** `200` (`EvidenceOut[]`), `401`, `403`, `404`

### `GET /api/v1/evidence/{evidence_id}`
- **Auth:** `get_authorized_evidence` · **Responses:** `200` (`EvidenceOut`), `401`, `403`, `404`
- Records a `view` entry in `custody_log`.

### `GET /api/v1/evidence/{evidence_id}/download`
- **Auth:** `get_authorized_evidence` · **Responses:** `200` (binary stream `FileResponse`), `401`, `403`, `404`
- Records a `download` entry in `custody_log`.

### `POST /api/v1/evidence/{evidence_id}/verify`
- **Auth:** `get_authorized_evidence` · **Responses:** `200` (`EvidenceVerifyOut`), `401`, `403`, `404`
- Recomputes SHA-256 on disk, appends `verify` custody entry, and emits `integrity_verification_failed` n8n webhook if `verified == false`.
```json
{
  "evidence_id": "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee",
  "filename": "auth.log",
  "verified": false,
  "expected_sha256": "a3f9...",
  "computed_sha256": "f910...",
  "verified_at": "2026-12-05T10:00:00Z"
}
```

### `POST /api/v1/evidence/{evidence_id}/transfer`
- **Auth:** `supervisor` or `admin` · **Responses:** `200` (`CustodyLogOut`), `401`, `403`, `404`, `422`
- Updates parent case `assigned_to`, logs `transfer` entry, and emits `custody_transfer` n8n webhook.
```json
{ "to_user_id": "22222222-2222-2222-2222-222222222222", "reason": "Escalate to forensic lab" }
```

### `GET /api/v1/evidence/{evidence_id}/custody`
- **Auth:** `get_authorized_evidence` · **Responses:** `200` (`CustodyLogOut[]`), `401`, `403`, `404`

---

## Ledger Audit

### `GET /api/v1/ledger`
- **Auth:** `supervisor` or `admin` · **Query Params:** `page` (default 1), `page_size` (1–100, default 25) · **Responses:** `200` (`LedgerListResponse`), `401`, `403`, `422`

### `GET /api/v1/ledger/verify`
- **Auth:** `supervisor` or `admin` · **Responses:** `200` (`LedgerVerifyOut`), `401`, `403`
- Emits `ledger_verification_failed` n8n webhook if `valid == false`.
```json
{
  "valid": false,
  "checked_entries": 1,
  "first_broken_entry_id": "cccccccc-cccc-cccc-cccc-cccccccccccc",
  "reason": "entry_hash mismatch (entry fields or details modified)",
  "head_hash": "b1c2..."
}
```

---

## AI, RAG, Reports & Dashboard

### `POST /api/v1/cases/{case_id}/ask`
- **Auth:** `get_authorized_case` + AI rate limit · **Responses:** `200` (`AskResponse`), `401`, `403`, `404`, `422`, `429`, `502`, `503`
```json
// Request
{ "question": "Which IP accessed deploy via SSH?" }

// 200 Response
{
  "answer": "Source indicates SSH access from 198.51.100.44.",
  "sources": [
    { "source_type": "evidence", "source_id": "eeeeeeee-...", "snippet": "Accepted publickey..." }
  ],
  "disclaimer": "AI assists; hashes decide authenticity."
}
```

### `POST /api/v1/cases/{case_id}/summarize`
- **Auth:** `get_authorized_case` + AI rate limit · **Responses:** `200` (`SummarizeResponse`), `401`, `403`, `404`, `429`, `502`, `503`

### `POST /api/v1/cases/{case_id}/report`
- **Auth:** `get_authorized_case` + AI rate limit · **Responses:** `201` (`AIReportOut`), `401`, `403`, `404`, `429`, `502`, `503`

### `GET /api/v1/cases/{case_id}/report/download`
- **Auth:** `get_authorized_case` · **Responses:** `200` (`application/pdf` attachment), `401`, `403`, `404` (if no report generated yet)

### `GET /api/v1/dashboard/stats`
- **Auth:** Any authenticated (scoped for investigators) · **Responses:** `200` (`DashboardStatsOut`), `401`
```json
{
  "total_cases": 1,
  "open_cases": 1,
  "critical_cases": 1,
  "total_evidence": 1,
  "total_custody_entries": 2,
  "ledger_valid": true,
  "cases_by_status": [{ "status": "open", "count": 1 }, { "status": "in_review", "count": 0 }, { "status": "closed", "count": 0 }],
  "cases_by_priority": [{ "priority": "low", "count": 0 }, { "priority": "medium", "count": 0 }, { "priority": "high", "count": 0 }, { "priority": "critical", "count": 1 }],
  "recent_cases": []
}
```
