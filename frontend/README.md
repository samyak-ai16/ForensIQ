# ForensIQ Frontend

React 18 + Vite + TypeScript client for the ForensIQ digital evidence and chain-of-custody platform, styled from `/design` (`forensiq_design_system.md`) and typed directly against `../backend/openapi.json`.

## Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## OpenAPI Type Generation

Whenever backend schemas change, re-export `../backend/openapi.json` and regenerate `src/types/openapi.ts`:

```bash
npm run generate:api
```

## Build & Typecheck

```bash
npm run typecheck
npm run build
```
