# Quickstart: Markdown to DOCX Fidelity Converter

This quickstart reflects the current runnable implementation (backend + browser UI + tests).

## Prerequisites

- Node.js 20 LTS
- Git LFS (required to fetch bundled binaries from this repo)
- Pandoc 3.x on `PATH` or bundled under `tools/pandoc` (required for DOCX export)
- Mermaid CLI (`mmdc`) on `PATH` (or available via local `node_modules/.bin` after install)
- A desktop browser (Chrome/Edge/Firefox)

Before first run after clone:

```bash
git lfs install
git lfs pull
```

## 1) Install dependencies

```bash
npm install
```

## 2) Start the app (backend + frontend)

```bash
npm run dev
```

Expected outcome:

- Backend listens at `http://localhost:3000`
- Frontend is reachable at `http://localhost:5173`
- Frontend `/api` calls proxy to backend

Health check (optional):

```bash
curl -s http://localhost:3000/api/v1/health
```

Expected output:

```json
{"status":"ok"}
```

## 3) Manual browser validation

1. Open `http://localhost:5173`
2. Upload markdown containing:
   - headings/lists
   - tables
   - fenced `mermaid` blocks
   - mixed-language text / emoji
3. Click **Convert**
4. Wait for status `completed`
5. Click **Download DOCX**

Expected outcome:

- Conversion reaches terminal status without page refresh
- Preview/warnings populate for the conversion
- Downloaded DOCX opens in Word-compatible editors

## 4) Validate Mermaid + warnings

Use markdown with an intentionally invalid Mermaid block:

```markdown
~~~mermaid
not_valid_mermaid_syntax @@@
~~~
```

Expected outcome:

- Conversion still completes via fallback behavior when possible
- `warningCount` is greater than zero
- Warnings endpoint/UI shows Mermaid-related warning entries

## 5) Validate retry/cancel recovery

Use this marker in markdown to trigger controlled failure on first run:

```text
<!-- MD2DOCX_TEST_FORCE_CONVERSION_FAILURE -->
```

Expected outcome:

- First attempt reaches `failed`
- Retry action (`POST /api/v1/conversions/{id}/retry`) returns `202`
- Retried run reaches `completed`

## 6) Run automated verification

```bash
npm run lint
npm run typecheck
npm test
npm run test:contract
npm run test:integration
npm run test:e2e
npm run test:fidelity
```

Expected outcome:

- All suites pass
- Contract tests validate create/status/download/preview/warnings/retry/cancel
- Integration/E2E tests validate convert, preview, warnings, and retry recovery flows
