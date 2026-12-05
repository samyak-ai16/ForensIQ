# Database Design

ForensIQ uses **PostgreSQL 16** with the **`pgvector`** extension managed via **SQLAlchemy 2.0** (`backend/app/db/models/`) and **Alembic** (`backend/alembic/versions/0001_initial_schema.py`).

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ cases : "creates (created_by)"
    users ||--o{ cases : "assigned (assigned_to)"
    users ||--o{ evidence : "uploads (uploaded_by)"
    users ||--o{ custody_log : "performs (performed_by)"
    users ||--o{ case_notes : "authors (author_id)"
    users ||--o{ ai_reports : "generates (generated_by)"

    cases ||--o{ evidence : "contains"
    cases ||--o{ case_notes : "has"
    cases ||--o{ embeddings : "scopes"
    cases ||--o{ ai_reports : "produces"

    evidence ||--o{ custody_log : "tracks"

    users {
        uuid id PK
        varchar(120) name
        varchar(255) email UK
        varchar(255) password_hash
        user_role role
        boolean is_active
        timestamptz created_at
    }

    cases {
        uuid id PK
        varchar(64) case_number UK
        varchar(255) title
        text description
        case_status status
        case_priority priority
        uuid created_by FK
        uuid assigned_to FK
        timestamptz created_at
        timestamptz updated_at
    }

    evidence {
        uuid id PK
        uuid case_id FK
        varchar(255) filename
        varchar(120) content_type
        bigint size_bytes
        varchar(512) storage_path
        varchar(64) sha256
        uuid uploaded_by FK
        timestamptz uploaded_at
        text extracted_text
    }

    custody_log {
        uuid id PK
        uuid evidence_id FK
        custody_action action
        uuid performed_by FK
        json details
        timestamptz timestamp
        varchar(64) prev_hash
        varchar(64) entry_hash
    }

    case_notes {
        uuid id PK
        uuid case_id FK
        uuid author_id FK
        text content
        timestamptz created_at
    }

    embeddings {
        uuid id PK
        uuid case_id FK
        varchar(32) source_type
        uuid source_id
        text chunk_text
        vector_768 embedding
    }

    ai_reports {
        uuid id PK
        uuid case_id FK
        text content
        uuid generated_by FK
        timestamptz generated_at
    }
```

---

## 2. Enums

| PostgreSQL Enum | Values |
|---|---|
| `user_role` | `investigator`, `supervisor`, `admin` |
| `case_status` | `open`, `in_review`, `closed` |
| `case_priority` | `low`, `medium`, `high`, `critical` |
| `custody_action` | `upload`, `view`, `verify`, `transfer`, `download` |

---

## 3. Table-by-Table Specification

### `users` (`app/db/models/user.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Generated via `uuid.uuid4` |
| `name` | `VARCHAR(120)` | `NOT NULL` | Display name |
| `email` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | Normalized lowercase; indexed (`ix_users_email`) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Bcrypt hash |
| `role` | `user_role` | `NOT NULL` | Default `investigator` |
| `is_active` | `BOOLEAN` | `NOT NULL` | Default `true`; blocks login/JWT if `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | UTC timestamp |

### `cases` (`app/db/models/case.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `case_number` | `VARCHAR(64)` | `NOT NULL, UNIQUE` | Indexed (`ix_cases_case_number`), e.g. `FIQ-2026-014` |
| `title` | `VARCHAR(255)` | `NOT NULL` | |
| `description` | `TEXT` | `NOT NULL` | Default `""` |
| `status` | `case_status` | `NOT NULL` | Default `open` |
| `priority` | `case_priority` | `NOT NULL` | Default `medium` |
| `created_by` | `UUID` | `FK -> users.id (ON DELETE RESTRICT), NOT NULL` | |
| `assigned_to` | `UUID` | `FK -> users.id (ON DELETE SET NULL), NULLABLE` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Updated on `PATCH /cases/{id}` & transfers |

### `evidence` (`app/db/models/evidence.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `case_id` | `UUID` | `FK -> cases.id (ON DELETE CASCADE), NOT NULL` | Indexed (`ix_evidence_case_id`) |
| `filename` | `VARCHAR(255)` | `NOT NULL` | Sanitized original filename |
| `content_type` | `VARCHAR(120)` | `NOT NULL` | Validated against allowlist |
| `size_bytes` | `BIGINT` | `NOT NULL` | Streamed byte count |
| `storage_path` | `VARCHAR(512)` | `NOT NULL` | Internal path (`<uuid>_<safe_name>`); omitted from `EvidenceOut` |
| `sha256` | `VARCHAR(64)` | `NOT NULL` | Indexed (`ix_evidence_sha256`) |
| `uploaded_by` | `UUID` | `FK -> users.id (ON DELETE RESTRICT), NOT NULL` | |
| `uploaded_at` | `TIMESTAMPTZ` | `NOT NULL` | |
| `extracted_text` | `TEXT` | `NULLABLE` | Populated for `.txt`, `.log`, `.csv`, `.json`, `.pdf` |

### `custody_log` (`app/db/models/custody_log.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `evidence_id` | `UUID` | `FK -> evidence.id (ON DELETE CASCADE), NOT NULL` | Indexed (`ix_custody_log_evidence_id`) |
| `action` | `custody_action` | `NOT NULL` | `upload`, `view`, `verify`, `transfer`, `download` |
| `performed_by` | `UUID` | `FK -> users.id (ON DELETE RESTRICT), NOT NULL` | |
| `details` | `JSON` | `NOT NULL` | Serialized canonically for `entry_hash` |
| `timestamp` | `TIMESTAMPTZ` | `NOT NULL` | Indexed (`ix_custody_log_timestamp`), strictly monotonic |
| `prev_hash` | `VARCHAR(64)` | `NOT NULL` | `"0" * 64` for genesis; previous `entry_hash` thereafter |
| `entry_hash` | `VARCHAR(64)` | `NOT NULL` | Indexed (`ix_custody_log_entry_hash`) |

### `case_notes` (`app/db/models/case_note.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `case_id` | `UUID` | `FK -> cases.id (ON DELETE CASCADE), NOT NULL` | Indexed (`ix_case_notes_case_id`) |
| `author_id` | `UUID` | `FK -> users.id (ON DELETE RESTRICT), NOT NULL` | |
| `content` | `TEXT` | `NOT NULL` | Indexed into `embeddings` on creation |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | |

### `embeddings` (`app/db/models/embedding.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `case_id` | `UUID` | `FK -> cases.id (ON DELETE CASCADE), NOT NULL` | Indexed (`ix_embeddings_case_id`) |
| `source_type` | `VARCHAR(32)` | `NOT NULL` | `"evidence"` or `"note"` |
| `source_id` | `UUID` | `NOT NULL` | Indexed (`ix_embeddings_source_id`) |
| `chunk_text` | `TEXT` | `NOT NULL` | Overlapping ~380-word text chunk |
| `embedding` | `VECTOR(768)` | `NOT NULL` | `Vector(768).with_variant(JSON(), "sqlite")` |

### `ai_reports` (`app/db/models/ai_report.py`)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | |
| `case_id` | `UUID` | `FK -> cases.id (ON DELETE CASCADE), NOT NULL` | Indexed (`ix_ai_reports_case_id`) |
| `content` | `TEXT` | `NOT NULL` | LLM-generated summary text |
| `generated_by` | `UUID` | `FK -> users.id (ON DELETE RESTRICT), NOT NULL` | |
| `generated_at` | `TIMESTAMPTZ` | `NOT NULL` | |

---

## 4. `pgvector` Usage & Dialects

- **Migration Activation:** `backend/alembic/versions/0001_initial_schema.py` executes `CREATE EXTENSION IF NOT EXISTS vector` when `bind.dialect.name == "postgresql"`.
- **Similarity Retrieval (`rag_service.py`):** On PostgreSQL, `retrieve_top_k` filters `WHERE case_id = :case_id` and sorts via `Embedding.embedding.cosine_distance(query_vector)` (`<=>` operator in `pgvector`) with `LIMIT k`.
- **SQLite Test Compatibility:** `Embedding.embedding` uses `Vector(768).with_variant(JSON(), "sqlite")`, and `retrieve_top_k` falls back to Python cosine similarity when `db.bind.dialect.name != "postgresql"`. This allows local `pytest` runs without Docker while CI and production execute native `pgvector` queries.
- **Note on Vector Indexes:** Currently `embeddings` relies on `ix_embeddings_case_id` + exact cosine distance scan within a single case (fast and 100% exact for per-case chunk counts). Adding an HNSW/IVFFlat index would only be needed if single cases grow to tens of thousands of chunks.
