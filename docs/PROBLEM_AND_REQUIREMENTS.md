# Problem Statement & Requirements

## 1. Problem Statement

Digital incident investigations often suffer from fragmented evidence handling: raw log files and disk exports are shared over ad-hoc channels without cryptographic baselines, manual custody spreadsheets can be altered silently, and investigators spend hours reading verbose logs across cases without structured cross-referencing. ForensIQ solves this by combining deterministic SHA-256 verification, an append-only hash-chained custody ledger, strict role-based access control, and case-scoped Retrieval-Augmented Generation (RAG) under a unified audit boundary.

## 2. Project Objectives

1. Guarantee bit-level evidence integrity from ingestion through archival via streaming SHA-256 computation and on-demand re-hashing.
2. Maintain a tamper-evident chain of custody where modifying any historical ledger record breaks the cryptographic hash chain and is automatically pinpointed.
3. Isolate investigation access by role (`investigator`, `supervisor`, `admin`) at the API dependency layer—never relying solely on frontend UI hiding.
4. Assist investigators with case-scoped RAG Q&A, case summarization, PDF reporting, n8n alerting, and read-only MCP agent access while ensuring AI never overrides cryptographic verification.

## 3. User Roles

| Role | Intended Persona | Capabilities |
|---|---|---|
| **Investigator** | Incident responder / digital forensics analyst | Register/sign in; create cases; view/update own or assigned cases; upload/view/download/verify evidence; add case notes; query case-scoped AI assistant; generate/download PDF reports. |
| **Supervisor** | Forensic lab lead / SOC manager | All Investigator capabilities across **all** cases; approve custody transfers (`POST /evidence/{id}/transfer`); audit the global custody ledger (`GET /ledger`); run full chain verification (`GET /ledger/verify`). |
| **Admin** | Platform / security administrator | All Supervisor capabilities plus user administration (`GET /users`, `POST /users`, `PATCH /users/{id}` to assign roles or disable accounts). |

## 4. Functional Requirements

| ID | Requirement | Implemented In |
|---|---|---|
| FR-01 | JWT login, public investigator registration, and `/auth/me` profile endpoint | `backend/app/routers/auth.py` |
| FR-02 | Admin-only user creation, listing, role updates, and account deactivation | `backend/app/routers/users.py` |
| FR-03 | Case CRUD with status/priority filtering, text search, and pagination | `backend/app/routers/cases.py` |
| FR-04 | Evidence multipart upload with MIME/size validation, UUID disk storage, and streaming SHA-256 | `backend/app/routers/evidence.py`, `services/hashing.py` |
| FR-05 | Re-hash verification returning expected vs computed SHA-256 and logging a `verify` entry | `backend/app/routers/evidence.py` |
| FR-06 | Supervisor/admin custody transfer updating `assigned_to` and recording a `transfer` entry | `backend/app/routers/evidence.py` |
| FR-07 | Hash-chained `custody_log` with genesis anchor and chain-walk tamper detector | `backend/app/services/ledger_service.py`, `routers/ledger.py` |
| FR-08 | Text extraction (`txt`, `log`, `csv`, `json`, `pdf`), chunking, pgvector storage, and grounded RAG Q&A | `backend/app/services/rag_service.py`, `routers/ai.py` |
| FR-09 | ReportLab PDF forensic report generation and download | `backend/app/services/report_service.py`, `routers/ai.py` |
| FR-10 | Signed n8n webhook notifications for transfers, failures, and critical cases | `backend/app/services/n8n_notifier.py`, `automation/n8n/` |
| FR-11 | Read-only MCP server exposing 5 API-backed forensic tools | `mcp_server/server.py`, `mcp_server/client.py` |

## 5. Non-Functional Requirements

| Category | Specification | Implementation Notes |
|---|---|---|
| **Security** | Bcrypt password hashing (`passlib`), HS256 JWT tokens, zero secrets in repo, sanitized filenames, uniform JSON error envelopes | `security.py`, `hashing.py`, `errors.py`, `.env.example` |
| **Reliability** | n8n webhook failures degrade silently after bounded retries/timeout; upload/note creation still succeeds if `GEMINI_API_KEY` is unset | `n8n_notifier.py`, `cases.py`, `evidence.py` |
| **Rate Limiting** | Sliding-window per-user+IP rate limit (`AI_RATE_LIMIT_PER_MINUTE`) returning HTTP 429 on AI routes | `backend/app/core/rate_limit.py` |
| **Usability & A11y** | Dark Security Operations UI, keyboard shortcuts (`⌘K`, `Escape`), skeleton loaders, empty states, toasts, responsive layout | `frontend/src/layouts/`, `frontend/src/components/` |
| **Maintainability** | Modular routers/services, OpenAPI-generated TypeScript types (`openapi-typescript`), automated lint + test + build CI | `ci.yml`, `frontend/src/types/openapi.ts` |

## 6. Scope & Out-of-Scope

### In Scope
- Individual case & digital artifact custody tracking, SHA-256 verification, hash-chained audit ledger, case-scoped RAG Q&A, PDF report export, n8n webhook alerting, and read-only MCP tool exposure.

### Out of Scope (Current Version)
- **Live disk/memory acquisition agents** (e.g., Volatility or remote endpoint imaging) — ForensIQ ingests exported files up to `MAX_UPLOAD_BYTES` (25 MiB default).
- **OCR on image evidence** — `.png` and `.jpg` files can be stored and SHA-256 verified, but `extract_text_from_file` does not run OCR, so images are not indexed into RAG.
- **Database-level WORM triggers / external timestamping authority (TSA)** — `custody_log` immutability is enforced at the API/service layer and verified cryptographically via hash chaining rather than PostgreSQL `RULE`/`TRIGGER` locks or external RFC 3161 TSA anchors.
- **Multi-worker distributed rate limiting & S3 object storage** — Rate limiting uses in-process memory and files are stored on local/volume disk (see [DEPLOYMENT.md](DEPLOYMENT.md) for cloud persistent volume / S3 trade-offs).
