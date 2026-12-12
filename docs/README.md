# ForensIQ Technical Documentation

**ForensIQ** is an AI-assisted digital evidence management and tamper-evident chain-of-custody platform built with FastAPI, PostgreSQL 16 (`pgvector`), React 18 + TypeScript, n8n workflow automation, and a read-only Model Context Protocol (MCP) server.

> *AI assists; cryptographic SHA-256 hashes decide authenticity.*

---

## Key Features

- **Streaming Evidence Ingestion & Hashing:** Uploads are validated by MIME type and size, streamed in 64 KiB chunks to UUID-prefixed paths, and fingerprinted with SHA-256 (`backend/app/services/hashing.py`).
- **Tamper-Evident Chain of Custody:** Every `upload`, `view`, `verify`, `transfer`, and `download` action appends an immutable `custody_log` entry chained via `SHA-256(prev_hash + evidence_id + action + performed_by + timestamp + canonical_json(details))` (`backend/app/services/ledger_service.py`).
- **Role-Based Access Control (RBAC):** Enforces `investigator`, `supervisor`, and `admin` permissions through FastAPI dependencies (`backend/app/core/deps.py`) and React route/UI guards (`frontend/src/features/auth/ProtectedRoute.tsx`).
- **Case-Isolated RAG & PDF Reports:** Extracts text from `.txt`, `.log`, `.csv`, `.json`, and `.pdf` artifacts, chunks with overlap (~380 words / 60-word overlap), indexes 768-dimensional vectors in `pgvector`, answers questions strictly from retrieved case context, and renders PDF reports via ReportLab.
- **Automation & Read-Only MCP Tools:** Emits HMAC-SHA256 signed event webhooks to n8n (`backend/app/services/n8n_notifier.py`) and exposes 5 read-only API-backed tools over MCP (`mcp_server/server.py`).

---

## Screenshots (Placeholders)

| View | Reference Design | Capture Placeholder |
|---|---|---|
| Login | `design/login/code.html` | `![Login Screen](./assets/login.png)` |
| Security Operations Dashboard | `design/dashboard/code.html` | `![Dashboard Screen](./assets/dashboard.png)` |
| Cases List | `design/cases_list/code.html` | `![Cases List Screen](./assets/cases_list.png)` |
| Case Detail (Evidence / Custody / AI / Report) | `design/case_detail_fiq_2026_014/code.html` | `![Case Detail Screen](./assets/case_detail.png)` |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Python 3.11+ (`Dockerfile` uses `3.11-slim`), FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyJWT, Passlib (`bcrypt==4.0.1`), ReportLab, `pypdf`, `httpx` |
| **Database** | PostgreSQL 16 with `pgvector` (`vector(768)` column; SQLite `JSON` fallback in local unit tests) |
| **Frontend** | React 18, Vite 5, TypeScript, Tailwind CSS, React Router v6, TanStack Query, Axios, React Hook Form + Zod, Recharts, `lucide-react` |
| **AI & Automation** | Gemini REST API (`gemini-3.5-flash-lite`, `gemini-embedding-001` via provider-agnostic `LLMService`), n8n (`n8nio/n8n`), Python MCP SDK 2.x (`MCPServer`) |
| **Testing & CI/CD** | `pytest` + `pytest-cov`, `ruff`, Vitest + React Testing Library + MSW, ESLint, Playwright, Docker Compose, GitHub Actions |

---

## Quick Start

```bash
cp .env.example .env
docker compose up --build
```

- **Web UI:** `http://localhost:5173`
- **API & Swagger Docs:** `http://localhost:8000/api/v1/docs`
- **n8n Workflow UI:** `http://localhost:5678`

Seeded demo accounts (`backend/app/db/seed.py`):
- `investigator@forensiq.lab` / `Investigator123!`
- `supervisor@forensiq.lab` / `Supervisor123!`
- `admin@forensiq.lab` / `Admin123!`

---

## Environment Variables

### Backend (`backend/app/core/config.py` / `.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_NAME` | `ForensIQ API` | OpenAPI title |
| `ENVIRONMENT` | `development` | Runtime environment label |
| `API_V1_PREFIX` | `/api/v1` | Router URL prefix |
| `CORS_ORIGINS` | `["http://localhost:3000","http://localhost:5173"]` | Allowed frontend origins |
| `DATABASE_URL` | `postgresql+psycopg://...` | SQLAlchemy connection string |
| `JWT_SECRET_KEY` | *(required in prod)* | HS256 signing secret |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Access token lifetime |
| `EVIDENCE_STORAGE_DIR` | `./storage/evidence` | Directory for uploaded artifacts |
| `MAX_UPLOAD_BYTES` | `26214400` (25 MiB) | Max multipart upload size |
| `ALLOWED_CONTENT_TYPES` | `text/plain, text/csv, application/json, application/pdf, application/octet-stream, image/png, image/jpeg` | Permitted MIME types |
| `LLM_PROVIDER` | `gemini` | Active `LLMService` provider |
| `GEMINI_API_KEY` | `""` | Google Gemini API key |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Chat/summarization model |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | 768-d embedding model |
| `AI_RATE_LIMIT_PER_MINUTE` | `20` | Sliding-window AI requests/min per user+IP |
| `N8N_WEBHOOK_URL` | `""` | Target n8n webhook URL (silent no-op if blank) |
| `N8N_WEBHOOK_SECRET` | `""` | Shared secret & HMAC-SHA256 signing key |
| `N8N_TIMEOUT_SECONDS` | `3.0` | Webhook HTTP timeout |
| `N8N_MAX_RETRIES` | `2` | Extra retry attempts on 5xx/network failure |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | Base URL used in n8n alert case links |
| `SEED_ON_START` | `true` (Docker) | Runs `python -m app.db.seed` in `entrypoint.sh` |

### Frontend (`frontend/.env.example`) & MCP Server (`mcp_server/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api/v1` | Axios base URL for React frontend |
| `FORENSIQ_API_BASE_URL` | `http://localhost:8000/api/v1` | REST base URL for MCP client |
| `FORENSIQ_SERVICE_TOKEN` | `""` | Supervisor/admin JWT Bearer token for MCP calls |
| `FORENSIQ_HTTP_TIMEOUT` | `10.0` | Timeout in seconds for MCP API requests |

---

## Project Structure

```text
ForensIQ/
├── .env.example
├── docker-compose.yml
├── docker-compose.dev.yml
├── docker-compose.e2e.yml
├── .github/workflows/
│   ├── ci.yml
│   └── cd.yml
├── automation/n8n/
│   └── forensiq_alert_workflow.json
├── backend/
│   ├── Dockerfile
│   ├── entrypoint.sh
│   ├── alembic.ini & alembic/
│   ├── openapi.json
│   └── app/
│       ├── main.py
│       ├── core/       (config, security, deps, errors, rate_limit)
│       ├── db/         (base, session, seed, models/)
│       ├── schemas/    (ai, auth, case, dashboard, evidence, ledger, user)
│       ├── routers/    (ai, auth, cases, dashboard, evidence, ledger, users)
│       ├── services/   (hashing, ledger_service, llm_service, rag_service, report_service, n8n_notifier)
│       └── tests/      (conftest, test_auth, test_cases_rbac, test_evidence_ledger, test_ai_reports, test_n8n_notifier)
├── frontend/
│   ├── Dockerfile & nginx.conf & vercel.json
│   └── src/
│       ├── api/, components/, features/, hooks/, layouts/, lib/, pages/, routes/, test/, types/
│   └── e2e/forensiq.spec.ts
├── mcp_server/
│   ├── Dockerfile, client.py, server.py, DEMO_TRANSCRIPT.md, tests/
├── design/             (Stitch design system & HTML reference screens)
└── docs/               (Technical documentation suite)
```

## Documentation Index

- [Problem & Requirements](PROBLEM_AND_REQUIREMENTS.md)
- [Architecture](ARCHITECTURE.md)
- [Database Design](DATABASE.md)
- [API Reference](API.md)
- [Testing Strategy & Coverage](TESTING.md)
- [AI Integration & Guardrails](AI_INTEGRATION.md)
- [Deployment Guide](DEPLOYMENT.md)
- [User Guide](USER_GUIDE.md)
