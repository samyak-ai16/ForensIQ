# ForensIQ Testing Strategy & Report

## 1. Test Strategy

ForensIQ uses a four-layer verification pyramid so cryptographic integrity, RBAC authorization, UI behavior, and external AI/automation integrations are verified independently and end-to-end:

1. **Backend Unit & Integration Tests (`pytest` + FastAPI `TestClient` + `pytest-cov`)**
   - Tests run against an isolated database (`TEST_DATABASE_URL` for PostgreSQL 16 + `pgvector` in CI, falling back to in-memory SQLite locally) and temporary evidence storage directories (`tmp_path`).
   - External LLM/embedding and n8n webhook HTTP calls are deterministically mocked (`MockLLMService`, `httpx.MockTransport`) while hashing, RBAC, ledger chaining, rate limiting, and ReportLab PDF generation execute real code paths.

2. **MCP Server Unit Tests (`pytest` + `httpx.MockTransport`)**
   - Verifies that `MCPServer` registers only the five read-only tools (`ToolAnnotations(read_only_hint=True, destructive_hint=False)`), forwards Bearer service tokens, rejects path-traversal/empty inputs, and maps HTTP errors cleanly.

3. **Frontend Component & Integration Tests (`Vitest` + `React Testing Library` + `MSW`)**
   - Uses Mock Service Worker (`msw/node`) to intercept `/api/v1/*` requests at the network boundary without stubbing Axios or TanStack Query internals.
   - Verifies form validation (React Hook Form + Zod), route guards (`ProtectedRoute`), role-based UI hiding, client-side upload checks, clipboard hash copying, integrity match/mismatch states, RAG source chip rendering, retry flows, and ledger audit failure diagnostics.

4. **End-to-End Tests (`Playwright` against `docker-compose` stack)**
   - Exercises the full containerized stack (`db`, `api`, `frontend`) with seeded accounts (`python -m app.db.seed`), verifying real file upload, disk tampering detection, custody timeline entries, global ledger verification, and investigator RBAC denial.

---

## 2. Test Cases Catalogue

### Backend (`backend/app/tests/`)

| ID | Module | Description | Expected Result | Status |
|---|---|---|---|---|
| BE-01 | `test_auth.py` | `GET /api/v1/health` database connectivity check | Returns HTTP 200 `{status: "ok", database: "ok"}` | Passed |
| BE-02 | `test_auth.py` | Register investigator, login with normalized email, fetch `/auth/me` | Returns 201 on register, JWT bearer token on login, user profile on `/auth/me` | Passed |
| BE-03 | `test_auth.py` | Login with wrong password | Returns 401 with consistent JSON `error` payload | Passed |
| BE-04 | `test_auth.py` | Access `/auth/me` with expired JWT | Returns 401 rejecting expired token | Passed |
| BE-05 | `test_cases_rbac.py` | Admin-only `/users` CRUD vs investigator/supervisor | Returns 403 for investigator/supervisor; 200/201 for admin | Passed |
| BE-06 | `test_cases_rbac.py` | Case create, filter, search, paginate, update status, and notes | Filters and paginates accurately; persists case notes | Passed |
| BE-07 | `test_cases_rbac.py` | Case isolation and `/ledger` RBAC | Unassigned investigator gets 403 on case and `/ledger`; supervisor gets 200 | Passed |
| BE-08 | `test_cases_rbac.py` | Idempotent demo seed script (`seed_demo_data`) | Running twice succeeds without duplicates and seeds `FIQ-2026-014` | Passed |
| BE-09 | `test_evidence_ledger.py` | `compute_file_sha256` determinism | Identical byte payloads produce identical 64-char hex digests | Passed |
| BE-10 | `test_evidence_ledger.py` | Upload validation (`.exe` MIME & >`MAX_UPLOAD_BYTES`) | Rejects disallowed MIME with 400 and oversized payload with 413 | Passed |
| BE-11 | `test_evidence_ledger.py` | Modified stored file + tampered `custody_log` entry | File verify returns `verified=false`; `verify_ledger_chain` reports exact `first_broken_entry_id` | Passed |
| BE-12 | `test_ai_reports.py` | Case-scoped RAG `/ask` with mocked LLM | Returns grounded answer, `disclaimer`, and source IDs strictly from target case | Passed |
| BE-13 | `test_ai_reports.py` | Report generation, PDF download, and AI rate limit | Returns 404 before generation, valid `%PDF-` bytes after, and 429 on limit exceed | Passed |
| BE-14 | `test_n8n_notifier.py` | Notifier skips when `N8N_WEBHOOK_URL` is unset | Returns `False` and makes 0 HTTP requests | Passed |
| BE-15 | `test_n8n_notifier.py` | Notifier sends HMAC-SHA256 signed payload & secret header | Sends matching `X-ForensIQ-Signature`, `X-ForensIQ-Secret`, and JSON body | Passed |
| BE-16 | `test_n8n_notifier.py` | Notifier retries transient HTTP 503 response | Retries and returns `True` when second attempt returns 202 | Passed |
| BE-17 | `test_n8n_notifier.py` | Notifier fails silently after exhausted retries | Catches `ConnectTimeout` after 3 attempts and returns `False` | Passed |

### MCP Server (`mcp_server/tests/`)

| ID | Module | Description | Expected Result | Status |
|---|---|---|---|---|
| MCP-01 | `test_mcp_server.py` | Registered tools and annotations audit | Exposes only the 5 read-only tools with `read_only_hint=True` | Passed |
| MCP-02 | `test_mcp_server.py` | All 5 tools call backend REST API with service token | Attaches `Bearer` token and returns structured `{ok: true, data}` JSON | Passed |
| MCP-03 | `test_mcp_server.py` | Reject path-traversal IDs, empty queries, and 404 responses | Returns structured `{ok: false, status_code: 422/404}` without crashing | Passed |

### Frontend (`frontend/src/test/`)

| ID | Module | Description | Expected Result | Status |
|---|---|---|---|---|
| FE-01 | `authAndRouting.test.tsx` | Login form Zod validation | Displays email and password validation errors before API submission | Passed |
| FE-02 | `authAndRouting.test.tsx` | Login API 401 handling | Renders `role="alert"` with `"Invalid email or password"` | Passed |
| FE-03 | `authAndRouting.test.tsx` | Protected route unauthenticated redirect | Redirects `/dashboard` without token to `/login` | Passed |
| FE-04 | `authAndRouting.test.tsx` | Protected route role guard | Redirects investigator visiting `/ledger` to `403 — Access Denied` | Passed |
| FE-05 | `authAndRouting.test.tsx` | Role-based sidebar visibility | Hides `Ledger Audit` & `User Management` for investigator; reveals per role | Passed |
| FE-06 | `evidenceAndHash.test.tsx` | `HashBadge` truncation and clipboard copy | Displays truncated hash and copies full 64-char SHA-256 via `clipboard.writeText` | Passed |
| FE-07 | `evidenceAndHash.test.tsx` | Client-side upload type & size validation | Blocks `.exe` MIME and >25 MB file with alert banner | Passed |
| FE-08 | `evidenceAndHash.test.tsx` | Valid evidence upload flow | Uploads `.txt` file and renders `"Evidence ingested"` toast | Passed |
| FE-09 | `evidenceAndHash.test.tsx` | Role-based `Transfer Custody` button visibility | Hidden for investigator; visible for supervisor | Passed |
| FE-10 | `evidenceAndHash.test.tsx` | Integrity verification match state | Shows `"Verification Match — Stored Artifact Intact"` with matching hashes | Passed |
| FE-11 | `evidenceAndHash.test.tsx` | Integrity verification mismatch state | Shows `"Verification Mismatch — TAMPERED"` with differing computed hash | Passed |
| FE-12 | `aiAndLedger.test.tsx` | AI Assistant chat, source chips, and disclaimer | Renders answer, clickable `evidence:`/`note:` chips, and authenticity disclaimer | Passed |
| FE-13 | `aiAndLedger.test.tsx` | AI Assistant error and retry recovery | Shows 502 error alert and recovers on clicking `Retry` | Passed |
| FE-14 | `aiAndLedger.test.tsx` | Ledger Audit broken chain detection | Clicking `Verify Entire Chain` highlights `first_broken_entry_id` | Passed |

### Playwright E2E (`frontend/e2e/forensiq.spec.ts`)

| ID | Module | Description | Expected Result | Status |
|---|---|---|---|---|
| E2E-01 | `forensiq.spec.ts` | Login -> create case -> upload -> verify pass -> tamper disk file -> verify `TAMPERED` -> custody timeline -> ledger verify | Full tamper detection and intact ledger verification succeed end-to-end | Configured (runs in Docker Compose / CI PRs) |
| E2E-02 | `forensiq.spec.ts` | Investigator RBAC restriction on `/ledger` | `Ledger Audit` hidden in sidebar; direct navigation renders `403 — Access Denied` | Configured (runs in Docker Compose / CI PRs) |

---

## 3. Running Tests Locally

### Backend & MCP Server
```bash
cd backend
.venv\Scripts\python.exe -m ruff check .
.venv\Scripts\python.exe -m pytest -v --cov=app --cov-report=term-missing

cd ..\mcp_server
..\backend\.venv\Scripts\ruff.exe check .
..\backend\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Unit & Component Tests
```bash
cd frontend
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

### Playwright E2E (against Docker Compose)
```bash
cd backend
mkdir -p storage/evidence
docker compose up -d --build db api frontend
docker compose exec -T api alembic upgrade head
docker compose exec -T api python -m app.db.seed

cd ../frontend
npx playwright install --with-deps chromium
npm run test:e2e
```

---

## 4. Observed Coverage Summary

### Backend (`pytest --cov=app`, 17/17 tests passed)
- **Total Statement Coverage:** **91%** (`1,563` statements, `134` missed)
- Key modules: `core/security.py` **100%**, `services/hashing.py` **97%**, `services/report_service.py` **97%**, `services/ledger_service.py` **96%**, `services/n8n_notifier.py` **95%**, `routers/ai.py` **100%**, `routers/ledger.py` **100%**, `routers/dashboard.py` **94%**, `routers/auth.py` **94%**, `core/rate_limit.py` **94%**.

### Frontend (`vitest run --coverage`, 14/14 tests passed)
- **All Files Coverage:** **56.79% Statements / 74.13% Branches / 52.05% Functions / 56.79% Lines**
- Key tested modules: `routes/AppRouter.tsx` **100%**, `features/auth/ProtectedRoute.tsx` **100%**, `components/StatusBadge.tsx` **100%**, `components/Skeleton.tsx` **100%**, `pages/ForbiddenPage.tsx` **100%**, `pages/LoginPage.tsx` **98.3%**, `components/HashBadge.tsx` **96.87%**, `lib/validation.ts` **92.59%**, `features/ai/AiAssistantTab.tsx` **92.52%**, `pages/LedgerAuditPage.tsx` **91.89%**, `pages/DashboardPage.tsx` **88.59%**, `pages/EvidenceDetailPage.tsx` **82.82%**.
