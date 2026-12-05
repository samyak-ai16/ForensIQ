# ForensIQ Backend

AI-assisted digital evidence management and chain-of-custody platform built with FastAPI, SQLAlchemy 2.0, PostgreSQL 16 (`pgvector`), and JWT authentication.

## Local Setup (Step 1)

1. Navigate to `backend/` and create a virtual environment:
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` and `JWT_SECRET_KEY` in `.env`.

3. Run database migrations (requires PostgreSQL 16 with `pgvector`):
   ```bash
   alembic upgrade head
   ```

4. Seed demo users (one per role), sample case `FIQ-2026-014`, and sample evidence:
   ```bash
   python -m app.db.seed
   ```
   Demo credentials:
   - Investigator: `investigator@forensiq.lab` / `Investigator123!`
   - Supervisor: `supervisor@forensiq.lab` / `Supervisor123!`
   - Admin: `admin@forensiq.lab` / `Admin123!`

5. Start the API server:
   ```bash
   uvicorn app.main:app --reload
   ```
   OpenAPI docs are available at `http://localhost:8000/api/v1/docs`.

## Running Tests and Linting

```bash
cd backend
pytest
ruff check .
```

## n8n Automation Workflow

1. From the repository root, copy `.env.example` to `.env` and start the full stack (`db`, `api`, `web`, `n8n`):
   ```bash
   cp .env.example .env
   docker compose up --build
   ```
2. Open the n8n UI at `http://localhost:5678` and complete initial owner setup.
3. Import the workflow from `../automation/n8n/forensiq_alert_workflow.json` (**Workflows -> Import from File**).
4. Configure credentials / environment variables in n8n (and `backend/.env`):
   - `N8N_WEBHOOK_SECRET` (must match between `backend/.env` and n8n's environment)
   - `FORENSIQ_SERVICE_TOKEN` (JWT used by n8n to call `POST /api/v1/cases/{id}/summarize` on failures)
   - Email SMTP credentials in the **Send Email Alert** node, plus optional `SLACK_WEBHOOK_URL` or `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`.
5. Activate the workflow in n8n so webhook calls to `http://n8n:5678/webhook/forensiq-events` trigger alerts.

