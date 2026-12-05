# ForensIQ

[![ForensIQ CI](https://github.com/OWNER/ForensIQ/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/ForensIQ/actions/workflows/ci.yml)

**ForensIQ** is an AI-assisted digital evidence management and tamper-evident chain-of-custody platform built for live demonstration and security review.

> *AI assists; cryptographic SHA-256 hashes decide authenticity.*

## Architecture

- **`backend/`** — Python 3.11+, FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL 16 + `pgvector`, streaming SHA-256 hashing, append-only hash-chained `custody_log`, case-scoped RAG, ReportLab PDF export, and signed n8n webhook notifications.
- **`frontend/`** — React 18, Vite, TypeScript, Tailwind CSS (Stitch Security Operations theme), TanStack Query, Axios, React Hook Form + Zod, Recharts, Vitest + MSW, and Playwright E2E.
- **`automation/n8n/`** — Exported n8n alert workflow JSON (`forensiq_alert_workflow.json`).
- **`mcp_server/`** — Read-only Python MCP SDK (`MCPServer`) exposing 5 API-backed forensic tools.
- **`docs/`** — [Testing Strategy & Coverage Report](docs/TESTING.md) · [Deployment Guide](docs/DEPLOYMENT.md).

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

`docker compose up --build` automatically waits for PostgreSQL + `pgvector`, runs `alembic upgrade head`, seeds demo users and sample case `FIQ-2026-014` on first boot, and serves the React + nginx UI.

- Frontend UI: `http://localhost:5173`
- FastAPI Swagger Docs: `http://localhost:8000/api/v1/docs`
- n8n UI: `http://localhost:5678`

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for hot-reload dev mode (`docker-compose.dev.yml`), free-tier cloud setup (Vercel + Render/Railway + Neon/Supabase), CD secrets, and the pre-demo viva checklist.

Demo accounts created by `app.db.seed`:
- `investigator@forensiq.lab` / `Investigator123!`
- `supervisor@forensiq.lab` / `Supervisor123!`
- `admin@forensiq.lab` / `Admin123!`

> Update the CI badge URL (`OWNER/ForensIQ`) in this README to match your GitHub repository slug.
