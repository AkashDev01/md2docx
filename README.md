# md2docx

`md2docx` is a TypeScript web application that converts Markdown files into high-fidelity DOCX output. It is designed to preserve structure and formatting details such as tables, Mermaid diagrams, styling semantics, indentation depth, and multilingual content.

The project includes:

- A backend conversion pipeline (Markdown ingestion, Mermaid rendering, Pandoc export)
- A frontend upload and conversion flow
- Dynamic preview and fidelity warnings
- Optional Dragon-style pointer interaction mode in preview
- Contract, integration, e2e, and fidelity regression tests

## Tech Stack

- Node.js 20+
- TypeScript (frontend + backend)
- Pandoc 3.x (DOCX conversion engine)
- Mermaid CLI (`mmdc`) for diagram rendering
- Vitest for automated test suites

## Repository Structure

```text
backend/    Conversion API and pipeline orchestration
frontend/   Web UI, upload flow, and preview experience
shared/     Shared API/domain types
tests/      Contract, integration, e2e, and fidelity tests
docs/       Architecture and supporting docs
specs/      Feature specs and implementation plans
```

## Prerequisites

Install the following before running locally:

- Node.js 20 LTS or newer
- npm (bundled with Node.js)
- Git LFS (required to fetch bundled Pandoc binaries)
- Pandoc 3.x (bundled under `tools/pandoc` for Windows; you can also install system Pandoc and set `MD2DOCX_PANDOC_PATH`)
- Mermaid CLI (`mmdc`) available via workspace dependencies after `npm install`

### Clone Requirements (Git LFS)

This repository stores `tools/pandoc/**` using Git LFS. After cloning:

```bash
git lfs install
git lfs pull
```

If LFS objects are not pulled, conversions will fail because Pandoc export is strict (no fallback conversion path).

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start backend and frontend together:

   ```bash
   npm run dev
   ```

3. Open the app:
   - Frontend: `http://localhost:5173`
   - Backend health: `http://localhost:3000/api/v1/health`

## Useful Commands

Run from repository root:

- `npm run dev` - start frontend and backend concurrently
- `npm run dev:frontend` - start only frontend
- `npm run dev:backend` - start only backend
- `npm run lint` - lint repository
- `npm run typecheck` - run TypeScript checks
- `npm test` - run full Vitest suite
- `npm run test:contract` - API contract tests
- `npm run test:integration` - integration tests
- `npm run test:e2e` - end-to-end tests
- `npm run test:fidelity` - fidelity regression tests

## API Contract

OpenAPI contract is available at:

- `specs/001-md-docx-converter/contracts/conversion-api.yaml`

## Documentation

- Product spec: `specs/001-md-docx-converter/spec.md`
- Quickstart: `specs/001-md-docx-converter/quickstart.md`
- Implementation tasks: `specs/001-md-docx-converter/tasks.md`
- Architecture notes: `docs/architecture/md2docx-architecture.md`

## Notes

This repository currently tracks implementation aligned with feature branch scope `001-md-docx-converter`, and is being published under `main` for ongoing development.
