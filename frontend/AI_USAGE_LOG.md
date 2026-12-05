# AI Usage Log (Frontend)

## Entry 1 — ForensIQ React + TypeScript Frontend

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Scaffolded React 18 + Vite + TypeScript frontend (`src/{api,components,features,hooks,layouts,pages,routes,lib,types}`), Tailwind CSS Stitch theme, `openapi-typescript` client types from `backend/openapi.json`, JWT memory/sessionStorage auth + 401 Axios interceptor, RBAC route guards, Dashboard with Recharts, Cases CRUD/Detail (6 tabs), drag-and-drop Evidence upload + SHA-256 verification, Transfer Custody modal, AI Assistant & PDF Report tabs, Ledger Audit, and Admin User Management.
- **Prompt Summary:** Build the ForensIQ frontend matching the Stitch design and backend OpenAPI spec, using React 18, Vite, Tailwind, React Query, Axios, RHF+Zod, Recharts, and lucide-react.
- **Output Summary:** Created `frontend/` application typed via `src/types/openapi.ts`, all feature modules, pages, layouts, and `.env.example`.
- **What I Should Validate or Change:**
  - Confirm `VITE_API_BASE_URL` in `.env` matches your running FastAPI server URL.
  - Test login with seeded role accounts (`investigator@forensiq.lab`, `supervisor@forensiq.lab`, `admin@forensiq.lab`) against a live PostgreSQL + FastAPI instance.
- **Reason:** Accelerated UI scaffolding and strict OpenAPI type wiring while maintaining clean, readable feature separation for live viva walkthroughs.

---

## Entry 2 — Frontend Vitest + MSW Tests, Playwright E2E & Extended CI

- **Tool:** Antigravity AI coding assistant
- **Date:** 2026-12-05
- **Task:** Added Vitest + React Testing Library + MSW unit/component tests (`src/test/{setup,handlers,testUtils}.ts`, `authAndRouting.test.tsx`, `evidenceAndHash.test.tsx`, `aiAndLedger.test.tsx`), ESLint config (`eslint.config.js`), Playwright E2E tests (`playwright.config.ts`, `e2e/forensiq.spec.ts`), frontend Docker image (`Dockerfile`, `nginx.conf`), extended `.github/workflows/ci.yml`, root `README.md` with status badge, and `docs/TESTING.md`.
- **Prompt Summary:** Add >=12 Vitest + RTL + MSW tests, Playwright E2E against Docker Compose, extend GitHub Actions with caching, coverage/Playwright artifacts, and document test strategy + observed coverage in `docs/TESTING.md`.
- **Output Summary:** Created 14 Vitest + MSW component/integration tests, 2 Playwright E2E specs (tamper detection lifecycle + investigator RBAC denial), full CI pipeline, and testing documentation.
- **What I Should Validate or Change:**
  - Update the GitHub repository slug (`OWNER/ForensIQ`) in `README.md` so the CI badge resolves to your repository.
  - Run `npm run test:e2e` locally once Docker Desktop is available to observe the live Chromium trace against `docker compose`.
- **Reason:** Standardized automated regression testing across unit, component, and end-to-end layers with deterministic MSW mocks and real coverage reporting.
