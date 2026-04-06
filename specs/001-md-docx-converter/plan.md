# Implementation Plan: Markdown to DOCX Fidelity Converter

**Branch**: `001-md-docx-converter` | **Date**: 2026-04-03 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/001-md-docx-converter/spec.md`

## Summary

Build a web application that converts markdown into high-fidelity DOCX while preserving tables, mermaid diagrams, styling semantics, indentation, and multilingual content. The architecture uses a TypeScript frontend for dynamic preview and interaction (including Pretext-driven layout and Dragon-style pointer effects), and a TypeScript backend that orchestrates Mermaid rendering and Pandoc DOCX generation with fidelity warnings and session-scoped output handling.

## Technical Context

**Language/Version**: TypeScript 5.x (frontend + backend), Node.js 20 LTS runtime, Pandoc 3.x CLI  
**Primary Dependencies**: `@chenglou/pretext`, `@mermaid-js/mermaid-cli`, Pandoc, unified/remark ecosystem, Playwright/Vitest tooling  
**Storage**: Ephemeral file storage for uploaded markdown, generated diagram assets, and DOCX outputs (session-scoped)  
**Testing**: Vitest unit tests, API contract tests, Playwright E2E tests, golden-file fidelity regression suite  
**Target Platform**: Modern desktop browsers (UI) + Windows/Linux server runtime (conversion service)  
**Project Type**: Web application (frontend + backend + shared contracts)  
**Performance Goals**: >=90% of <=1MB conversions finish within 20s; preview refresh p95 under 150ms after input changes; status updates visible within 1s  
**Constraints**: High fidelity preservation is prioritized; no long-term document retention; multilingual and mixed-direction text support; graceful degradation for invalid mermaid  
**Scale/Scope**: v1 supports single-file interactive conversion sessions, 100 concurrent conversion jobs per deployment target, and a benchmark corpus of at least 100 markdown samples

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-Phase 0 Gate Review

- `.specify/memory/constitution.md` currently contains placeholder template text and no enforceable principles.
- **Gate status**: PASS (provisional), because no ratified constitutional constraints are defined yet.
- Working guardrails applied in this plan:
  - Prefer free/open tools with explicit licensing.
  - Keep decisions traceable to measurable success criteria in the spec.
  - Preserve portability and avoid lock-in where reasonable.

### Post-Phase 1 Re-Check

- Phase 1 artifacts (research, data model, contracts, quickstart) do not conflict with any explicit constitutional rule.
- **Gate status**: PASS (provisional, unchanged).

## Project Structure

### Documentation (this feature)

```text
specs/001-md-docx-converter/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── conversion-api.yaml
└── tasks.md
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── app/
│   ├── features/
│   │   ├── upload/
│   │   ├── preview/
│   │   ├── fidelity-warnings/
│   │   └── dragon-pointer/
│   ├── lib/
│   │   ├── pretext/
│   │   └── api-client/
│   └── styles/
└── tests/

backend/
├── src/
│   ├── api/
│   ├── services/
│   │   ├── conversion/
│   │   ├── mermaid/
│   │   └── export/
│   ├── workers/
│   └── lib/
└── tests/

shared/
├── contracts/
└── types/

tests/
├── contract/
├── integration/
└── fidelity/
```

**Structure Decision**: Use a web-application split (`frontend`, `backend`, `shared`) so the UI can optimize real-time Pretext rendering while the backend isolates binary orchestration and conversion workloads. Shared contracts keep API behavior stable and testable.

## Complexity Tracking

No constitution violations require formal justification at this time.
