# System Architecture

## 1. System Context Diagram

```mermaid
flowchart LR
    Inv["Investigator / Supervisor / Admin\n(Browser)"] -->|HTTPS / REST + JWT| Web["React + Vite Web UI\n(Nginx / Vercel)"]
    Web -->|"/api/v1/* (Axios)"| API["ForensIQ FastAPI\nBackend"]
    Agent["AI Client\n(Claude Desktop / MCP Client)"] -->|stdio MCP| MCP["ForensIQ MCP Server\n(Read-Only Tools)"]
    MCP -->|"REST + Bearer Service JWT"| API
    API -->|SQLAlchemy 2.0 + pgvector| DB[("PostgreSQL 16\n+ pgvector")]
    API -->|"64 KiB Streaming I/O"| Disk[("Evidence Storage\nVolume")]
    API -->|"HTTPS REST\n(generateContent / embedContent)"| Gemini["Gemini API\n(LLM & 768-d Embeddings)"]
    API -->|"Signed JSON Webhook\n(X-ForensIQ-Signature)"| N8N["n8n Automation\nWorkflow"]
    N8N -->|"POST /cases/{id}/summarize"| API
    N8N -->|"SMTP / Slack / Telegram"| Alerts["SOC Notifications"]
```

---

## 2. Backend Component Architecture

```mermaid
flowchart TD
    Main["app/main.py\nCORS + Error Handlers"] --> Routers["Routers\n(auth, users, cases, evidence, ledger, ai, dashboard)"]
    Routers --> Deps["core/deps.py + core/rate_limit.py\nJWT Auth, RBAC, AI Sliding Window"]
    Routers --> Services["Services Layer"]
    Services --> Hashing["hashing.py\nUUID Paths + SHA-256"]
    Services --> Ledger["ledger_service.py\nHash-Chained Custody Log"]
    Services --> RAG["rag_service.py\nExtract + Chunk + pgvector"]
    Services --> LLM["llm_service.py\nLLMService -> GeminiLLMService"]
    Services --> Report["report_service.py\nReportLab PDF Builder"]
    Services --> Notifier["n8n_notifier.py\nHMAC-Signed Webhook"]
    Deps --> ORM["SQLAlchemy 2.0 Models\n(db/models/)"]
    Services --> ORM
    ORM --> Postgres[("PostgreSQL 16 + pgvector")]
```

---

## 3. Request Flow: Upload -> Hash -> Ledger

```mermaid
sequenceDiagram
    actor U as Investigator / Supervisor
    participant UI as React Frontend
    participant API as FastAPI (evidence.py)
    participant Hash as hashing.py
    participant Disk as Evidence Volume
    participant RAG as rag_service.py
    participant Ledger as ledger_service.py
    participant DB as PostgreSQL + pgvector

    U->>UI: Drop file on EvidenceTab
    UI->>UI: Client check (MIME/ext & <= 25 MiB)
    UI->>API: POST /api/v1/cases/{id}/evidence (multipart)
    API->>API: Verify JWT + Case RBAC + ALLOWED_CONTENT_TYPES
    API->>Hash: stream_save_and_hash(64 KiB chunks)
    Hash->>Disk: Write <uuid>_<sanitized_name>
    Hash-->>API: (safe_name, storage_path, size_bytes, sha256)
    API->>RAG: extract_text_from_file(txt/log/csv/json/pdf)
    API->>DB: Insert Evidence row + flush
    API->>Ledger: append_custody_entry(action="upload")
    Ledger->>DB: Read latest CustodyLog -> compute entry_hash -> insert
    opt extracted_text present and GEMINI_API_KEY configured
        API->>RAG: index_source_text -> chunk -> embed(768-d) -> insert embeddings
    end
    API-->>UI: 201 EvidenceOut (without storage_path)
```

---

## 4. RAG Pipeline Flow

1. **Ingestion (`cases.py` & `evidence.py`):**
   - `extract_text_from_file` extracts UTF-8 text from `.txt`, `.log`, `.csv`, `.json`, and `.pdf` (via `pypdf`).
   - `chunk_text` splits text into `380`-word chunks (~500 tokens) with a `60`-word overlap.
   - `index_source_text` deletes any stale embeddings for `(case_id, source_type, source_id)`, calls `LLMService.embed(chunk)` (768 dimensions), and writes `Embedding` rows.
   - **Resilience trade-off:** If `GEMINI_API_KEY` is unconfigured (`503` from `GeminiLLMService`), `upload_evidence` and `create_case_note` log a warning and still persist the evidence/note so non-AI operations never fail.
2. **Query (`POST /api/v1/cases/{case_id}/ask`):**
   - Embeds the investigator's question into a 768-d vector.
   - `retrieve_top_k` filters strictly by `Embedding.case_id == case_id` and orders by `Embedding.embedding.cosine_distance(query_vector)` on PostgreSQL (`pgvector`) or Python cosine similarity on SQLite tests (`k=5`).
   - Passes only the retrieved snippets plus `SYSTEM_PROMPT` (which forbids claims unsupported by retrieved context) to `LLMService.generate`.
   - Returns `{answer, sources, disclaimer: "AI assists; hashes decide authenticity."}`.

---

## 5. Tamper-Evident Custody Ledger Hash Chain

Every row in `custody_log` is cryptographically linked to the row immediately preceding it globally in `custody_log`:

```text
Entry 0 (Genesis): prev_hash = "0" * 64
Entry k:           prev_hash = Entry(k-1).entry_hash

entry_hash = SHA-256(
    prev_hash
    + str(evidence_id)
    + action.value
    + str(performed_by)
    + timestamp.astimezone(UTC).isoformat()
    + json.dumps(details or {}, sort_keys=True, separators=(",", ":"))
)
```

- **Monotonic Timestamp Tie-Breaker:** In `append_custody_entry`, if `datetime.now(UTC) <= last_entry.timestamp` (common in fast automated tests), the timestamp advances by `+1 microsecond`. This guarantees unambiguous chronological ordering (`ORDER BY timestamp ASC, id ASC`) without needing an extra sequence column.
- **Chain Verification (`verify_ledger_chain`):** Walks every row from genesis, validating both `entry.prev_hash == expected_prev` and `entry.entry_hash == compute_entry_hash(...)`. On any mismatch, it stops and returns `valid=False` with `first_broken_entry_id` and `reason`.

---

## 6. Security Design

| Control | Mechanism | Code Location |
|---|---|---|
| **Password Storage** | Bcrypt via `passlib.context.CryptContext` (`bcrypt==4.0.1` pinned for passlib compatibility) | `backend/app/core/security.py` |
| **JWT Authentication** | HS256 signed tokens (`sub`, `role`, `iat`, `exp`) validated against active DB user (`is_active=True`) | `backend/app/core/security.py`, `deps.py` |
| **RBAC Enforcement** | `require_roles(...)` for route roles; `ensure_case_access` isolates investigators to `created_by` or `assigned_to` | `backend/app/core/deps.py` |
| **Privilege Escalation Guard** | `POST /auth/register` hardcodes `role=UserRole.INVESTIGATOR`; only `admin` via `POST /users` can assign elevated roles | `backend/app/routers/auth.py`, `users.py` |
| **Upload Hardening** | Allowlisted MIME types, streaming byte cap (`MAX_UPLOAD_BYTES`), regex-sanitized filenames, UUID disk paths, `storage_path` omitted from `EvidenceOut` | `backend/app/services/hashing.py`, `schemas/evidence.py` |
| **Frontend Token Handling** | Primary in-memory variable + tab-scoped `sessionStorage` fallback; Axios attaches `Authorization` header and redirects on `401` | `frontend/src/lib/authStorage.ts`, `api/client.ts` |
| **Webhook Integrity** | `N8nNotifier` sends both `X-ForensIQ-Secret` and `X-ForensIQ-Signature: sha256=<hmac>` over canonical JSON | `backend/app/services/n8n_notifier.py` |

---

## 7. Design Decisions & Discrepancies Flagged

| Decision / Observation | Trade-Off & Code Reality |
|---|---|
| **Global vs Per-Evidence Ledger Chain** | `custody_log` uses a single global hash chain rather than one independent chain per evidence item. This makes `GET /ledger/verify` verify the entire database history in one linear sweep (`O(N)`), though concurrent high-throughput writes would need a DB table lock or `SELECT ... FOR UPDATE` in multi-worker deployments. |
| **API-Enforced Append-Only Ledger** | There are no `PUT`/`PATCH`/`DELETE` endpoints for `custody_log`, matching the plan. However, PostgreSQL itself does not have a `BEFORE UPDATE OR DELETE` trigger blocking direct SQL mutations; tampering is detected via `verify_ledger_chain` rather than prevented at the Postgres trigger level. |
| **Dashboard Full-Chain Scan** | `GET /api/v1/dashboard/stats` calls `verify_ledger_chain(db)` on each request so the Dashboard Integrity Panel reflects live status. At large ledger sizes (>100k rows), this should be cached or moved to a background check. |
| **In-Memory Rate Limiter** | `SlidingWindowRateLimiter` stores hit timestamps in process memory keyed by `{user_id}:{client_host}`. Simple and zero-dependency for single-instance demos, but not shared across multiple Gunicorn/Uvicorn replicas (would require Redis). |
| **On-Demand PDF Rendering** | `ai_reports` stores the generated text summary and metadata, while `GET /cases/{id}/report/download` dynamically renders the ReportLab PDF from the latest `AIReport` + current evidence/custody rows. Note that if new evidence is added *after* a report is generated, the PDF reflects the updated evidence table alongside the earlier AI summary until a new report is generated. |
| **n8n Ledger Failure Summarization** | In `automation/n8n/forensiq_alert_workflow.json`, both `integrity_verification_failed` and `ledger_verification_failed` branch into `Generate AI Incident Note` (`POST /cases/{id}/summarize`). Because `GET /ledger/verify` is global (`case_id: null`), that HTTP node uses `continueOnFail: true` so the alert still sends with `"Not applicable or unavailable"`. |
