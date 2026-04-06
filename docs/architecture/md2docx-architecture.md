# md2docx architecture and runbook

This document captures the implemented architecture for conversion, preview, recovery, and local operations.

## Runtime layout

- **Backend**: `backend/src/main.ts` starts HTTP server + session cleanup scheduler.
- **Frontend**: Vite app (`frontend/index.html`, `frontend/src/main.ts`) mounts upload/preview/recovery UI.
- **Shared contracts**: `shared/types` mirrors API schemas from `specs/001-md-docx-converter/contracts/conversion-api.yaml`.
- **Storage**: Session-scoped file system under `MD2DOCX_STORAGE_ROOT` (default `data/sessions`).

## Backend flow

1. `POST /api/v1/conversions` queues a conversion and stores source markdown.
2. Pipeline (`conversionPipelineService`) transitions:
   - `queued -> preprocessing -> converting -> completed|failed|cancelled`
3. Stages:
   - markdown ingestion/normalization
   - Mermaid rendering (or warning fallback)
   - preview snapshot generation
   - DOCX export (Pandoc or fallback DOCX)
   - output metadata persistence and download token issuance

## Implemented API surface

- `POST /api/v1/conversions`
- `GET /api/v1/conversions/{conversionId}`
- `DELETE /api/v1/conversions/{conversionId}`
- `POST /api/v1/conversions/{conversionId}/retry`
- `GET /api/v1/conversions/{conversionId}/preview`
- `GET /api/v1/conversions/{conversionId}/warnings`
- `GET /api/v1/conversions/{conversionId}/download`

All route-level failures use:

```json
{ "error": { "code": "string", "message": "string" } }
```

## Preview + Dragon mode

- **Preview payload** is generated server-side from normalized/prepared markdown and fetched by frontend preview store.
- **Pretext-backed layout** is handled in `frontend/src/lib/pretext/previewLayoutEngine.ts`.
- **Dragon mode** uses:
  - `dragonPointerRuntime.ts` (canvas tail simulation)
  - `PreviewPane.tsx` line influence transform
  - `DragonPointerToggle.tsx` with reduced-motion fallback

## Recovery model (US3)

- `DELETE /conversions/{id}` returns `202` with current job status for session owner.
- `POST /conversions/{id}/retry` accepts only failed jobs and re-queues same conversion id.
- Controlled failure marker (for deterministic test recovery):

```text
<!-- MD2DOCX_TEST_FORCE_CONVERSION_FAILURE -->
```

Pipeline fails on first encounter, then succeeds after retry (`retryCount > 0` path).

## Observability + maintenance

- Backend timing metrics:
  - conversion pipeline duration
  - preview generation duration
  - implemented in `backend/src/lib/observability/metrics.ts`
- Frontend timing metrics:
  - conversion create
  - preview fetch
  - warnings fetch
  - preview layout
  - implemented in `frontend/src/lib/pretext/previewMetrics.ts`
- Session cleanup scheduler:
  - `backend/src/lib/storage/sessionCleanupScheduler.ts`
  - configured by:
    - `MD2DOCX_SESSION_TTL_MS`
    - `MD2DOCX_SESSION_CLEANUP_INTERVAL_MS`

## Local runbook

```bash
npm install
npm run dev
```

- Backend: `http://localhost:3000`
- Frontend: `http://localhost:5173`

Verification:

```bash
npm run lint
npm run typecheck
npm test
npm run test:contract
npm run test:integration
npm run test:e2e
npm run test:fidelity
```
