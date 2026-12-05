# AI Usage Log

This log records AI-assisted generation and scaffolding across the ForensIQ backend project for academic transparency and viva defense.

---

## Entry 1 — Step 1: Project Setup, Config, DB Models, Migrations, and Auth

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Project scaffolding, configuration (`config.py`), password/JWT security (`security.py`), RBAC dependencies (`deps.py`), error handlers (`errors.py`), SQLAlchemy 2.0 ORM models (`users`, `cases`, `evidence`, `custody_log`, `case_notes`, `embeddings`, `ai_reports`), Alembic initial migration (`0001_initial_schema.py`), authentication router (`/api/v1/auth/*`), health endpoint (`/api/v1/health`), and initial auth tests.
- **Prompt Summary:** Generate Step 1 of the ForensIQ FastAPI + PostgreSQL/pgvector backend with clean, viva-defensible code, Pydantic v2 settings, JWT auth, bcrypt hashing, and Alembic setup.
- **Output Summary:** Created `backend/requirements.txt`, `backend/.env.example`, `backend/pyproject.toml`, `backend/app/core/*`, `backend/app/db/*`, `backend/alembic/*`, `backend/app/schemas/{auth,user}.py`, `backend/app/routers/auth.py`, `backend/app/main.py`, and `backend/app/tests/test_auth.py`.
- **What I Should Validate or Change:**
  - Verify `JWT_SECRET_KEY` is replaced with a secure random value in `.env` before running outside local development.
  - Review `0001_initial_schema.py` against a live PostgreSQL 16 + `pgvector` instance using `alembic upgrade head`.
  - Confirm `ALLOWED_CONTENT_TYPES` and `MAX_UPLOAD_BYTES` match your expected demo evidence files.
- **Reason:** Accelerated boilerplate setup for SQLAlchemy 2.0 models, Alembic configuration, and JWT authentication while keeping every module small enough to inspect and defend line-by-line.

---

## Entry 2 — AI Integration Part A: n8n Workflow & Backend Notifier

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Exported n8n alert workflow (`automation/n8n/forensiq_alert_workflow.json`), backend webhook notifier (`backend/app/services/n8n_notifier.py`), Docker Compose services (`backend/Dockerfile`, `backend/docker-compose.yml`), unit tests (`backend/app/tests/test_n8n_notifier.py`), and README import guide.
- **Prompt Summary:** Build an n8n webhook workflow for custody transfers, integrity/ledger failures, and critical cases; validate shared secret header; summarize failures via `/cases/{id}/summarize`; notify via Email/Slack/Telegram; add a resilient backend notifier with HMAC signing, retries, timeout, and mocked tests.
- **Output Summary:** Created the n8n workflow JSON, `N8nNotifier` service, configuration fields (`N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `N8N_TIMEOUT_SECONDS`, `N8N_MAX_RETRIES`), Docker Compose stack (`db`, `api`, `n8n`), and 4 mocked notifier unit tests.
- **What I Should Validate or Change:**
  - Replace `N8N_WEBHOOK_SECRET` and `FORENSIQ_SERVICE_TOKEN` in `.env` before running Docker Compose.
  - Configure real SMTP credentials inside the n8n Email node after importing `forensiq_alert_workflow.json`.
  - Wire `N8nNotifier.notify(...)` into the `cases`, `evidence`, and `ledger` routers once Backend Steps 2–4 are completed.
- **Reason:** Generated clean webhook signing/retry scaffolding and n8n JSON node wiring while keeping failure isolation strict so offline automation never breaks evidence operations.

---

## Entry 3 — AI Integration Part B: Read-Only ForensIQ MCP Server

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Read-only Python MCP server (`mcp_server/server.py`, `mcp_server/client.py`), unit tests (`mcp_server/tests/test_mcp_server.py`), Claude Desktop setup (`mcp_server/README.md`), and demo transcript (`mcp_server/DEMO_TRANSCRIPT.md`).
- **Prompt Summary:** Build an API-backed read-only MCP server with Python MCP SDK exposing `verify_evidence`, `get_custody_trail`, `verify_ledger_chain`, `get_case_summary`, and `search_case_context`, authenticated with a service token, plus tests, client config, and demo transcript.
- **Output Summary:** Built `MCPServer` (MCP SDK 2.x) exposing the 5 annotated read-only tools over `ForensIQApiClient` with input validation, Bearer token auth, mocked HTTP unit tests, Claude Desktop JSON config, and demo transcript.
- **What I Should Validate or Change:**
  - Supply a real `FORENSIQ_SERVICE_TOKEN` (supervisor/admin JWT) in `mcp_server/.env` or Claude Desktop config.
  - Verify live end-to-end tool calls after Backend Steps 2–4 implement `/evidence/{id}/verify`, `/evidence/{id}/custody`, `/ledger/verify`, `/cases/{id}/summarize`, and `/cases/{id}/ask`.
- **Reason:** Ensured strict read-only separation (API-only, no DB driver, `ToolAnnotations(readOnlyHint=True)`) and clean `mcp` 2.x SDK compliance.

---

## Entry 4 — Backend Steps 2–5: Full Services, Routers, Seed Script, Tests & CI

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Completed remaining backend modules (`users`, `cases`, `evidence`, `ledger`, `ai`, `dashboard` routers; `hashing`, `ledger_service`, `llm_service`, `rag_service`, `report_service`; `rate_limit.py`, `seed.py`, `.github/workflows/ci.yml`, and 17 backend tests).
- **Prompt Summary:** Finish all ForensIQ backend core logic, endpoints, RAG/Report services, seed script, tests, and GitHub Actions CI.
- **Output Summary:** Implemented all 22 OpenAPI endpoints under `/api/v1`, streaming SHA-256 hashing, append-only hash-chained `custody_log` with tamper walk, case-scoped pgvector RAG with grounded prompt, ReportLab PDF report export, rate limiting, seed script, and CI pipeline.
- **What I Should Validate or Change:**
  - Provide a real `GEMINI_API_KEY` in `backend/.env` before testing live `/ask`, `/summarize`, and `/report` endpoints.
  - Run `alembic upgrade head` and `python -m app.db.seed` against PostgreSQL 16 + `pgvector`.
- **Reason:** Accelerated full-stack completion and test coverage while keeping services decoupled and easy to explain during viva defense.

---

## Entry 5 — Production Dockerfiles, Compose Stacks, CD Workflow & Deployment Docs

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Production multi-stage Dockerfiles (`backend/Dockerfile`, `backend/entrypoint.sh`, `frontend/Dockerfile`, `frontend/nginx.conf`, `mcp_server/Dockerfile`), root `docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.e2e.yml`, `.env.example`, `frontend/vercel.json`, `.github/workflows/cd.yml`, and `docs/DEPLOYMENT.md`.
- **Prompt Summary:** Prepare ForensIQ for local single-command Docker Compose demo and free-tier cloud deployment (Vercel, Render/Railway, Neon/Supabase) with zero hardcoded secrets and GitHub Actions CD.
- **Output Summary:** Created non-root multi-stage backend image with automatic migrations/seeding, gzip + SPA nginx frontend image, full production and hot-reload Compose stacks with named volumes, GHCR + Vercel/Render/Railway CD pipeline, and deployment/troubleshooting guide.
- **What I Should Validate or Change:**
  - Replace placeholder values in `.env` (copied from `.env.example`) before deploying or running Compose.
  - Configure repository secrets (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `RENDER_DEPLOY_HOOK_URL` or `RAILWAY_TOKEN`) and variable `PROD_API_BASE_URL` for GitHub Actions CD.
  - Attach a persistent disk or S3-compatible bucket before storing real evidence in cloud environments.
- **Reason:** Standardized reproducible single-command demo execution and documented ephemeral disk risks and free-tier cloud deployment parameters cleanly.

---

## Entry 6 — Security & Code Review Remediation

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Full codebase security and code-quality audit, plus six separate remediation commits with regression tests (`test_security_fixes.py`) covering RAG prompt-injection delimiting/escaping, upload magic-byte & executable-spoofing blocking, ReportLab XML escaping & PDF extraction bounds, concurrent `custody_log` write locking, production JWT secret/claim validation, and Gemini `x-goog-api-key` header migration.
- **Prompt Summary:** Review the codebase for auth/JWT, hashing, RBAC/IDOR, uploads, SQLi, prompt injection, secrets, CORS, rate limiting, error leakage, ledger races, and code quality; tabulate findings and fix Critical/High issues in separate commits with before/after tests.
- **Output Summary:** Produced structured severity-ranked audit table and committed six targeted fixes verified by 6 new regression tests (`test_security_fixes.py`) and the full backend test suite.
- **What I Should Validate or Change:**
  - Review the remaining Medium/Low recommendations (e.g., `/auth/login` rate limiting, ORM-level `CustodyLog` mutation guard, `PATCH /cases/{id}` `assigned_to` role restriction) if extending beyond the current scope.
  - Ensure `GEMINI_API_KEY` is never logged by reverse proxies or client debuggers.
- **Reason:** Eliminated Critical and High security findings in isolated, revertible commits without altering intended application behavior.


