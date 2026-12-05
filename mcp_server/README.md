# ForensIQ Read-Only MCP Server

Exposes five **read-only** forensic tools over the Model Context Protocol (`stdio` transport) authenticated against the ForensIQ REST API via a service JWT token. No database drivers or write/delete tools are included.

## Exposed Tools

- `verify_evidence(evidence_id)` — Re-hashes stored evidence via `POST /api/v1/evidence/{id}/verify`.
- `get_custody_trail(evidence_id)` — Fetches chronological custody entries via `GET /api/v1/evidence/{id}/custody`.
- `verify_ledger_chain()` — Walks the full hash chain via `GET /api/v1/ledger/verify`.
- `get_case_summary(case_id)` — Generates a case summary via `POST /api/v1/cases/{id}/summarize`.
- `search_case_context(case_id, query)` — Queries case-scoped RAG context via `POST /api/v1/cases/{id}/ask`.

## Setup

```bash
cd mcp_server
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
```

Set `FORENSIQ_API_BASE_URL` and `FORENSIQ_SERVICE_TOKEN` (obtain a supervisor/admin JWT from `POST /api/v1/auth/login` so `GET /api/v1/ledger/verify` is authorized).

## Claude Desktop / MCP Client Config

Add to `claude_desktop_config.json` (or any MCP-compatible client configuration):

```json
{
  "mcpServers": {
    "forensiq": {
      "command": "python",
      "args": ["C:/Users/Dell/OneDrive/Desktop/ForensIQ/mcp_server/server.py"],
      "env": {
        "FORENSIQ_API_BASE_URL": "http://localhost:8000/api/v1",
        "FORENSIQ_SERVICE_TOKEN": "<paste-supervisor-jwt-here>"
      }
    }
  }
}
```

## Running Tests

```bash
cd mcp_server
pytest -v
```
