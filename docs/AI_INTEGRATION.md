# AI Integration & Guardrails

ForensIQ separates **algorithmic assistance** (highlighted in violet `#8B5CF6` in the UI) from **cryptographic proof** (SHA-256 digests and the hash-chained `custody_log`).

---

## 1. Where AI Is Used

| Capability | Endpoint / Component | Model / Protocol |
|---|---|---|
| **Case-Scoped RAG Q&A** | `POST /api/v1/cases/{id}/ask` (`rag_service.py`) | Gemini `gemini-embedding-001` (768-d) + `gemini-3.5-flash-lite` + `pgvector` |
| **Case Summarization** | `POST /api/v1/cases/{id}/summarize` (`rag_service.py`) | `gemini-3.5-flash-lite` grounded in case metadata, evidence hashes, notes, and text snippets |
| **Forensic Report Drafting** | `POST /api/v1/cases/{id}/report` (`report_service.py`) | LLM executive summary persisted in `ai_reports` + ReportLab PDF export |
| **n8n Incident Enrichment** | `automation/n8n/forensiq_alert_workflow.json` | Webhook triggers `/cases/{id}/summarize` on integrity/ledger failures before sending Email/Slack/Telegram alerts |
| **Read-Only MCP Tools** | `mcp_server/server.py`, `mcp_server/client.py` | Official Python MCP SDK (`MCPServer` 2.x over stdio) calling the FastAPI REST API |

---

## 2. Prompts & Grounding Guardrails

### System Prompt (`backend/app/services/rag_service.py`)

```text
You are ForensIQ, a forensic investigation assistant.
Answer the investigator's question using ONLY the provided case context excerpts.
Cite the supporting source IDs in your answer.
If the retrieved context does not contain enough evidence to answer, explicitly state
that the context is insufficient—do NOT invent, extrapolate, or make unsupported claims.
```

### Guardrails Implemented in Code
1. **Strict Case Isolation:** `retrieve_top_k` filters `WHERE Embedding.case_id == case_id` before similarity ranking so chunks from Case B can never leak into Case A's prompt.
2. **Low Temperature:** `GeminiLLMService.generate` uses `temperature: 0.2` to minimize creative drift.
3. **Empty-Index Short-Circuit:** If `retrieve_top_k` returns zero chunks for the case, `ask_case_question` returns `"No indexed evidence text or case notes are available for this case yet."` without calling the LLM.
4. **Source Citations & UI Boundary:** `AskResponse` returns `sources` (`source_type`, `source_id`, `snippet`) plus `disclaimer: "AI assists; hashes decide authenticity."`, and the UI renders clickable chips linking straight to `/evidence/{id}` or the Notes tab.
5. **Rate Limiting:** `enforce_ai_rate_limit` caps `/ask`, `/summarize`, and `/report` to `AI_RATE_LIMIT_PER_MINUTE` (default `20` requests per 60s per user+IP).
6. **Read-Only MCP Toolset:** `mcp_server/server.py` exposes only 5 tools (`verify_evidence`, `get_custody_trail`, `verify_ledger_chain`, `get_case_summary`, `search_case_context`) annotated with `read_only_hint=True, destructive_hint=False`, authenticated via `FORENSIQ_SERVICE_TOKEN`, with zero direct DB access.

---

## 3. Input & Output Validation

- **RAG & Summarize:** Requests are validated with Pydantic v2 (`AskRequest.question` `2..2000` chars). Upstream LLM HTTP or schema failures map cleanly to `502 Bad Gateway` / `503 Service Unavailable` without exposing API keys.
- **MCP Server:** `validate_resource_id` enforces `^[A-Za-z0-9_-]{1,64}$` (blocking path traversal such as `../etc/passwd`), and `validate_query` enforces non-empty strings `<= 2000` chars before making any HTTP call.
- **n8n Webhook:** `Validate Secret & Payload` IF node checks `headers['x-forensiq-secret'] == $env.N8N_WEBHOOK_SECRET` and non-empty `body.event_type`; `N8nNotifier` also sends `X-ForensIQ-Signature: sha256=<hmac>`.

---

## 4. Limitations

- **Supported Text Formats Only:** `extract_text_from_file` extracts `.txt`, `.log`, `.csv`, `.json`, and `.pdf` (via `pypdf`). Scanned image-only PDFs, `.png`, `.jpg`, and binary `.bin` artifacts are hashed and stored, but have `extracted_text = null` and are not searchable via RAG.
- **Fixed Word-Window Chunking:** `chunk_text` uses `380` whitespace-delimited words with `60`-word overlap rather than a model-specific tokenizer.
- **Summary Truncation:** `summarize_case` truncates each evidence item's `extracted_text` snippet to the first `500` characters to fit prompt budgets cleanly.
- **No Automated Re-Indexing on `GEMINI_API_KEY` Addition:** If evidence or notes are uploaded while `GEMINI_API_KEY` is blank, indexing is skipped cleanly; those items would need re-uploading or a future backfill job once a key is added.

---

## 5. Why AI Never Decides Authenticity

In digital forensics, admissibility requires **deterministic, reproducible proof**:
- A probabilistic LLM cannot inspect raw file bytes on disk, verify bit-for-bit integrity, or detect single-byte tampering inside a binary image.
- Therefore, ForensIQ delegates authenticity **exclusively** to SHA-256 file hashing (`hashing.py`) and the SHA-256 chained `custody_log` (`ledger_service.py`).
- AI is restricted to **discovery and drafting** (answering questions over extracted text, summarizing incident timelines, and formatting n8n alerts or PDF executive summaries) and is visually isolated in violet with the explicit reminder: **"AI assists; hashes decide authenticity."**
