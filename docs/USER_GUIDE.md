# User Guide (By Role)

Demo accounts seeded by `python -m app.db.seed` (or `docker compose up --build` on first boot):

| Role | Email | Password |
|---|---|---|
| **Investigator** | `investigator@forensiq.lab` | `Investigator123!` |
| **Supervisor** | `supervisor@forensiq.lab` | `Supervisor123!` |
| **Admin** | `admin@forensiq.lab` | `Admin123!` |

---

## 1. Investigator Walkthrough

1. **Sign In:** Open `http://localhost:5173/login` and sign in as `investigator@forensiq.lab` (or click **Create an account** on `/register` to self-register as an investigator).
2. **Dashboard:** Review open/critical caseload cards, status/priority charts, and the Ledger Integrity banner. Note that **Ledger Audit** and **User Management** links are hidden in the sidebar for investigators.
3. **Create a Case:** Click **New Case** -> enter a title, optional custom case number (or leave blank for auto-generated `FIQ-YYYY-XXXXXX`), priority, and description -> **Create Case**.
4. **Ingest Evidence:** Open the case -> select the **Evidence** tab -> drag and drop a `.txt`, `.log`, `.csv`, `.json`, `.pdf`, `.png`, or `.jpg` file (max 25 MB). ForensIQ streams the upload, displays progress, computes the SHA-256 baseline, and records an `upload` custody entry.
5. **Verify Integrity:** Click **Verify Integrity** on the evidence row or inside `/evidence/{id}`.
   - **VERIFIED (green):** Expected and computed SHA-256 hashes match.
   - **TAMPERED (red):** Disk bytes changed since ingestion; both expected and computed hashes are displayed side-by-side and an n8n failure alert is triggered if configured.
6. **Add Notes & Query AI Assistant:**
   - Open the **Notes** tab to document triage observations (indexed for case RAG).
   - Open the **AI Assistant** tab -> ask a case question (e.g. *"Which IP accessed deploy?"*) -> inspect grounded source chips linking back to the evidence or note, or click **Summarize Case**.
7. **Generate PDF Report:** Open the **Report** tab -> click **Generate Report** -> once stored, click **Download PDF** to download `forensiq_<case_number>_report.pdf`.

---

## 2. Supervisor Walkthrough

Supervisors inherit all Investigator capabilities **across every case in the platform**, plus chain-of-custody governance:

1. **Cross-Case Oversight:** Open **Cases** to search, filter by `status`/`priority`, and inspect cases created by any investigator.
2. **Approve Custody Transfer:** Open an evidence item -> click **Transfer Custody** (warning icon/button) -> enter the target custodian's User UUID and transfer reason -> **Confirm Transfer**. This updates the case's `assigned_to` custodian, appends a `transfer` entry to `custody_log`, and emits an n8n webhook notification.
3. **Audit & Verify the Global Ledger:**
   - Click **Ledger Audit** in the sidebar (`/ledger`).
   - Browse chronological custody entries across all evidence items.
   - Click **Verify Entire Chain** (or **Run Chain Verification** on the Dashboard) to cryptographically walk every entry from genesis. If any entry's fields or `prev_hash` were altered, ForensIQ highlights the exact `first_broken_entry_id`.

---

## 3. Admin Walkthrough

Admins inherit all Supervisor capabilities plus account lifecycle management:

1. **Open User Management:** Click **User Management** in the sidebar (`/users`).
2. **Create Privileged Users:** Click **Add User** -> fill in name, email, password, and role (`investigator`, `supervisor`, or `admin`). (Public `/register` only creates `investigator` accounts.)
3. **Modify Roles or Disable Accounts:** Use the inline role dropdown or **Disable** / **Enable** button on any user row (`PATCH /api/v1/users/{id}`). Disabled users are immediately blocked from logging in or using existing JWT tokens.

---

## 4. Using the Read-Only MCP Server (AI Agent)

1. Obtain a Supervisor or Admin JWT via `POST /api/v1/auth/login`.
2. Configure `mcp_server/server.py` in Claude Desktop (`claude_desktop_config.json`) with `FORENSIQ_API_BASE_URL` and `FORENSIQ_SERVICE_TOKEN` (see [mcp_server/README.md](../mcp_server/README.md)).
3. Ask the agent questions such as *"Has evidence 12 been tampered with?"* — the agent calls `verify_evidence`, `get_custody_trail`, and `verify_ledger_chain` read-only over the REST API without touching the database.
