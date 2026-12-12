# ForensIQ Deployment Guide

This guide covers both the single-command **local Docker Compose demo** (viva fallback) and **free-tier cloud deployment** (Vercel + Render/Railway + Neon/Supabase).

---

## 1. Local Production Demo (Docker Compose)

From the repository root:

```bash
cp .env.example .env
# Edit .env to set strong local passwords/secrets and optional GEMINI_API_KEY
docker compose up --build
```

What happens automatically on startup:
1. **`db`** (`pgvector/pgvector:pg16`) initializes PostgreSQL 16 and waits for `pg_isready`.
2. **`api`** runs [entrypoint.sh](file:///c:/Users/Dell/OneDrive/Desktop/ForensIQ/backend/entrypoint.sh) as non-root user `forensiq`, executes `alembic upgrade head` (creating the `vector` extension and tables), seeds demo users (`investigator`, `supervisor`, `admin`) + sample case `FIQ-2026-014` when `SEED_ON_START=true`, and launches `uvicorn`.
3. **`web`** serves the Vite production bundle via `nginx` with gzip compression and SPA fallback (`try_files $uri $uri/ /index.html;`) on `http://localhost:5173`.
4. **`n8n`** starts on `http://localhost:5678` with `automation/n8n/` mounted read-only.

Optional MCP container (`mcp` profile):
```bash
docker compose --profile mcp up --build -d mcp
```

### Hot-Reload Development Stack

```bash
cp .env.example .env
docker compose -f docker-compose.dev.yml up --build
```
- FastAPI reloads automatically on edits inside `backend/app/`.
- Vite dev server reloads automatically on edits inside `frontend/src/`.

---

## 2. Cloud Free-Tier Deployment

### Step A — PostgreSQL 16 + `pgvector` (Neon or Supabase)

- **Neon (free tier):** Create a project -> copy the pooled/direct Postgres URI -> run `CREATE EXTENSION IF NOT EXISTS vector;` in the Neon SQL Editor (or let Alembic run it).
- **Supabase (free tier):** Create a project -> **Database -> Extensions -> enable `vector`** -> copy the Connection String (Session Pooler / Direct IPv4/URI).
- Format `DATABASE_URL` for SQLAlchemy `psycopg` v3:
  ```text
  postgresql+psycopg://<USER>:<PASSWORD>@<HOST>:5432/<DBNAME>?sslmode=require
  ```

### Step B — Backend API (Render or Railway)

#### Option 1: Render Web Service (Free Tier)
- **Root Directory:** `backend`
- **Runtime:** Python 3 (or Docker using `backend/Dockerfile`)
- **Build Command (native Python):** `pip install -r requirements.txt`
- **Start Command (native Python):**
  ```bash
  alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT
  ```
- **Health Check Path:** `/api/v1/health`

#### Option 2: Railway
- **Root Directory:** `backend` (auto-detects `backend/Dockerfile` with `entrypoint.sh`)
- **Start Command:** Leave empty to use `Dockerfile` `ENTRYPOINT` + `CMD`, or set `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

#### Required Backend Environment Variables
| Variable | Example / Notes |
|---|---|
| `DATABASE_URL` | `postgresql+psycopg://user:pass@host/db?sslmode=require` |
| `JWT_SECRET_KEY` | 32+ random hex chars (`openssl rand -hex 32`) |
| `JWT_ALGORITHM` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` |
| `CORS_ORIGINS` | `["https://forensiq.vercel.app"]` (exact Vercel origin, JSON array) |
| `EVIDENCE_STORAGE_DIR` | `/app/storage/evidence` (or persistent mount path) |
| `MAX_UPLOAD_BYTES` | `26214400` |
| `LLM_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | Google AI Studio key |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` |
| `SEED_ON_START` | `true` for first demo boot, then set `false` |

> **File Storage Warning (Ephemeral Disks):** Render's free web service and Railway's default container filesystem are **ephemeral**—uploaded evidence files stored on local disk are wiped on redeploy or spin-down, which causes subsequent `/evidence/{id}/verify` or `/download` calls to fail (`404 Stored evidence file is missing`). For persistent cloud storage, attach a **Render Persistent Disk / Railway Volume** mounted at `/app/storage/evidence`, or migrate `stream_save_and_hash` / `compute_file_sha256` in `backend/app/services/hashing.py` to an **S3-compatible bucket** (Cloudflare R2 free 10 GB tier, AWS S3, or Backblaze B2).

### Step C — Frontend (Vercel)

- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Fallback:** Already configured in [vercel.json](file:///c:/Users/Dell/OneDrive/Desktop/ForensIQ/frontend/vercel.json) so deep links (`/cases/...`, `/ledger`) resolve to `/index.html`.
- **Environment Variable:**
  - `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`

---

## 3. GitHub Actions CD Setup

The CD workflow ([cd.yml](file:///c:/Users/Dell/OneDrive/Desktop/ForensIQ/.github/workflows/cd.yml)) runs automatically after `ForensIQ CI` succeeds on `main` (or via manual `workflow_dispatch`):
1. Builds and pushes `forensiq-api` and `forensiq-web` container images to GitHub Container Registry (`ghcr.io`).
2. Triggers Render (`RENDER_DEPLOY_HOOK_URL`) or Railway (`RAILWAY_TOKEN`, `RAILWAY_SERVICE_ID`) if configured in GitHub Secrets.
3. Builds and deploys the Vercel frontend (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, and repository variable `PROD_API_BASE_URL`) if configured.

---

## 4. Troubleshooting

- **CORS error in browser console:** Ensure `CORS_ORIGINS` on the backend is a valid JSON array containing the exact frontend origin with scheme and no trailing slash (e.g. `["https://forensiq.vercel.app"]`).
- **`type "vector" does not exist` on migration:** Enable `vector` extension on your Postgres database (`CREATE EXTENSION IF NOT EXISTS vector;`) using a database role with extension privileges before running `alembic upgrade head`.
- **503 on `/ask`, `/summarize`, or `/report`:** `GEMINI_API_KEY` is blank or invalid. Set a valid key and restart the API.
- **401 redirect loop on frontend:** Clear `sessionStorage` or ensure `JWT_SECRET_KEY` is consistent across container restarts (do not rely on ephemeral generated secrets in multi-instance production).
- **Evidence verification fails after cloud redeploy:** Your backend used ephemeral container storage instead of a persistent volume or S3-compatible bucket.

---

## 5. Pre-Demo Checklist (Viva)

- [ ] `GET /api/v1/health` returns `{"status": "ok", "database": "ok"}` (HTTP 200).
- [ ] Seeded accounts work (`investigator@forensiq.lab`, `supervisor@forensiq.lab`, `admin@forensiq.lab`).
- [ ] Sample case `FIQ-2026-014` and sample evidence `auth_gateway_2026_014.log` are visible in UI.
- [ ] Clicking **Verify Integrity** on sample evidence shows **VERIFIED** (green).
- [ ] Clicking **Verify Entire Chain** on Ledger Audit shows **Entire Chain Verified**.
- [ ] `GEMINI_API_KEY` is configured if demonstrating live RAG Q&A, Case Summary, and PDF Report generation.
- [ ] Backup plan ready: local `docker compose up --build` verified offline in case conference/lab Wi-Fi drops.
