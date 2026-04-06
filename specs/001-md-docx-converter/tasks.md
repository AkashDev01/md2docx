# Tasks: Markdown to DOCX Fidelity Converter

**Input**: Design documents from `/specs/001-md-docx-converter/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/conversion-api.yaml`, `quickstart.md`

**Tests**: Include contract, integration, and fidelity tasks because the plan explicitly defines Vitest, API contract tests, Playwright E2E, and golden-file fidelity regression.

**Organization**: Tasks are grouped by user story so each story remains independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`) for traceability
- Every task includes a concrete file path

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the project skeleton and baseline tooling for a TypeScript web app with backend conversion orchestration.

- [X] T001 Create repository structure and placeholder modules in `frontend/src/app/.gitkeep`, `backend/src/api/.gitkeep`, `shared/types/.gitkeep`, and `tests/contract/.gitkeep`
- [X] T002 Initialize workspace package configuration in `package.json` and workspace manifests in `frontend/package.json` and `backend/package.json`
- [X] T003 [P] Configure TypeScript project references in `tsconfig.base.json`, `frontend/tsconfig.json`, and `backend/tsconfig.json`
- [X] T004 [P] Configure linting/formatting in `.eslintrc.cjs`, `.prettierrc`, and `.eslintignore`
- [X] T005 [P] Add runtime environment templates in `.env.example` and `backend/.env.example`
- [X] T006 Implement binary prerequisite checker for Pandoc and Mermaid CLI in `backend/src/lib/tooling/checkBinaries.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Build core platform components required before user-story delivery.

**⚠️ CRITICAL**: No user-story implementation begins until these tasks are complete.

- [X] T007 Define shared API/domain types from conversion contract in `shared/types/conversion.ts` and `shared/types/fidelityWarning.ts`
- [X] T008 Create backend server bootstrap and route registration in `backend/src/api/server.ts` and `backend/src/api/routes/index.ts`
- [X] T009 [P] Implement session-scoped file storage abstraction in `backend/src/lib/storage/sessionStore.ts`
- [X] T010 [P] Implement conversion job state machine in `backend/src/services/conversion/jobStateMachine.ts`
- [X] T011 [P] Implement unified error mapping middleware in `backend/src/api/middleware/errorHandler.ts`
- [X] T012 [P] Implement frontend conversion API client in `frontend/src/lib/api-client/conversionApi.ts`
- [X] T013 Implement markdown upload validation rules in `backend/src/lib/validation/markdownValidation.ts`
- [X] T014 Implement conversion worker runner shell in `backend/src/workers/conversionWorker.ts`

**Checkpoint**: Foundation complete; user stories can proceed.

---

## Phase 3: User Story 1 - Convert markdown to high-fidelity DOCX (Priority: P1) 🎯 MVP

**Goal**: Upload markdown and receive downloadable DOCX preserving structure, tables, Mermaid diagrams, indentation, and style semantics.

**Independent Test**: Upload representative markdown with headings/lists/tables/mermaid, run conversion, download DOCX, and verify fidelity checklist passes for core elements.

### Tests for User Story 1

- [X] T015 [P] [US1] Add contract test for `POST /api/v1/conversions` and `GET /api/v1/conversions/{conversionId}` in `tests/contract/conversions.create-status.spec.ts`
- [X] T016 [P] [US1] Add contract test for `GET /api/v1/conversions/{conversionId}/download` in `tests/contract/conversions.download.spec.ts`
- [X] T017 [P] [US1] Add integration test for markdown-to-DOCX happy path in `tests/integration/us1-convert-docx.spec.ts`
- [X] T018 [P] [US1] Add fidelity regression fixtures for table/style/indentation cases in `tests/fidelity/fixtures/us1-core-fidelity.md` and `tests/fidelity/baselines/us1-core-fidelity.json`

### Implementation for User Story 1

- [X] T019 [US1] Implement markdown ingestion and normalization service in `backend/src/services/conversion/markdownIngestionService.ts`
- [X] T020 [US1] Implement Mermaid rendering service with asset outputs in `backend/src/services/mermaid/mermaidRenderService.ts`
- [X] T021 [US1] Implement Pandoc DOCX export service with reference-doc support in `backend/src/services/export/pandocDocxService.ts`
- [X] T022 [US1] Implement end-to-end conversion pipeline orchestration in `backend/src/services/conversion/conversionPipelineService.ts`
- [X] T023 [US1] Implement conversion creation endpoint in `backend/src/api/routes/conversions/createConversionRoute.ts`
- [X] T024 [US1] Implement conversion status and download endpoints in `backend/src/api/routes/conversions/conversionStatusRoute.ts` and `backend/src/api/routes/conversions/downloadRoute.ts`
- [X] T025 [US1] Implement output metadata persistence and tokenized download handling in `backend/src/services/conversion/outputDocumentRepository.ts`
- [X] T026 [US1] Implement upload-to-convert UI flow in `frontend/src/features/upload/UploadConvertPage.tsx`
- [X] T027 [US1] Implement conversion status polling and download action hook in `frontend/src/features/upload/useConversionStatus.ts`

**Checkpoint**: User Story 1 is independently functional (MVP).

---

## Phase 4: User Story 2 - Verify output before export (Priority: P2)

**Goal**: Provide dynamic preview and fidelity warnings before download, including optional Dragon-style pointer interaction.

**Independent Test**: Load markdown, confirm preview updates on edits/refresh, verify warnings appear for partial fidelity scenarios, and toggle Dragon mode without breaking conversion flow.

### Tests for User Story 2

- [X] T028 [P] [US2] Add contract test for `GET /api/v1/conversions/{conversionId}/preview` and `/warnings` in `tests/contract/conversions.preview-warnings.spec.ts`
- [X] T029 [P] [US2] Add integration test for preview refresh behavior in `tests/integration/us2-preview-refresh.spec.ts`
- [X] T030 [P] [US2] Add integration test for warning visibility on partially preserved content in `tests/integration/us2-fidelity-warning.spec.ts`

### Implementation for User Story 2

- [X] T031 [US2] Implement Pretext-backed preview layout engine in `frontend/src/lib/pretext/previewLayoutEngine.ts`
- [X] T032 [US2] Implement preview endpoint in `backend/src/api/routes/conversions/previewRoute.ts`
- [X] T033 [US2] Implement warnings endpoint in `backend/src/api/routes/conversions/warningsRoute.ts`
- [X] T034 [US2] Implement preview state store and refresh triggers in `frontend/src/features/preview/previewStore.ts`
- [X] T035 [US2] Implement dynamic preview rendering component in `frontend/src/features/preview/PreviewPane.tsx`
- [X] T036 [US2] Implement fidelity warning panel with source-section mapping in `frontend/src/features/fidelity-warnings/FidelityWarningsPanel.tsx`
- [X] T037 [US2] Integrate preview and warning modules into upload screen in `frontend/src/features/upload/UploadConvertPage.tsx`
- [X] T038 [US2] Implement Dragon pointer runtime (segment physics + text influence) in `frontend/src/features/dragon-pointer/dragonPointerRuntime.ts`
- [X] T039 [US2] Implement Dragon mode toggle with reduced-motion fallback in `frontend/src/features/dragon-pointer/DragonPointerToggle.tsx` and `frontend/src/features/preview/PreviewPane.tsx`

**Checkpoint**: User Stories 1 and 2 both work independently.

---

## Phase 5: User Story 3 - Recover gracefully from conversion issues (Priority: P3)

**Goal**: Provide clear failure messaging, retry/cancel controls, and robust recovery for malformed or unsupported markdown scenarios.

**Independent Test**: Submit malformed/oversized markdown, observe actionable error messaging, retry with corrected file, and complete conversion without restarting session.

### Tests for User Story 3

- [X] T040 [P] [US3] Add contract test for `POST /api/v1/conversions/{conversionId}/retry` and `DELETE /api/v1/conversions/{conversionId}` in `tests/contract/conversions.retry-cancel.spec.ts`
- [X] T041 [P] [US3] Add integration test for failure-to-retry recovery workflow in `tests/integration/us3-retry-recovery.spec.ts`

### Implementation for User Story 3

- [X] T042 [US3] Implement retry endpoint route and state reset logic in `backend/src/api/routes/conversions/retryRoute.ts`
- [X] T043 [US3] Implement cancel endpoint route and cancellation handling in `backend/src/api/routes/conversions/cancelRoute.ts`
- [X] T044 [US3] Implement failure classification and user-facing error builder in `backend/src/services/conversion/conversionErrorService.ts`
- [X] T045 [US3] Implement recovery UI actions (retry, replace file, cancel) in `frontend/src/features/upload/RecoveryActions.tsx`
- [X] T046 [US3] Implement client-side file constraint messaging in `frontend/src/features/upload/uploadValidation.ts`

**Checkpoint**: All user stories are independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final hardening, observability, documentation, and validation across stories.

- [X] T047 [P] Document final architecture and runbook notes in `docs/architecture/md2docx-architecture.md`
- [X] T048 Execute corpus-level fidelity benchmark and store summary in `tests/fidelity/reports/fidelity-summary.md`
- [X] T049 [P] Add preview and conversion latency instrumentation in `frontend/src/lib/pretext/previewMetrics.ts` and `backend/src/lib/observability/metrics.ts`
- [X] T050 Implement session artifact cleanup scheduler in `backend/src/lib/storage/sessionCleanupScheduler.ts`
- [X] T051 Validate end-to-end quickstart and update expected outputs in `specs/001-md-docx-converter/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: starts immediately
- **Phase 2 (Foundational)**: depends on Phase 1 completion
- **Phase 3+ (User Stories)**: each depends on Phase 2 completion
- **Phase 6 (Polish)**: depends on completion of targeted user stories

### User Story Dependencies

- **US1 (P1)**: starts after Foundational; no dependency on US2/US3
- **US2 (P2)**: starts after Foundational; integrates with US1 endpoints but remains independently testable
- **US3 (P3)**: starts after Foundational; relies on conversion lifecycle but remains independently testable

### Within-Story Ordering

- Write tests first (contract/integration/fidelity), then implementation
- Implement backend services/routes before frontend story wiring
- Complete independent story checkpoint before moving to next priority

---

## Parallel Opportunities

- **Setup**: T003, T004, T005 can run in parallel
- **Foundational**: T009, T010, T011, T012 can run in parallel
- **US1**: T015-T018 can run in parallel; T026 and T027 parallelize after T023-T025
- **US2**: T028-T030 parallel; T034-T036 parallel after T031-T033
- **US3**: T040 and T041 parallel; T042-T044 parallel before T045-T046
- **Polish**: T047 and T049 parallel

---

## Parallel Example: User Story 1

```bash
# Parallel test creation
Task: "T015 [US1] contract test in tests/contract/conversions.create-status.spec.ts"
Task: "T016 [US1] contract test in tests/contract/conversions.download.spec.ts"
Task: "T017 [US1] integration test in tests/integration/us1-convert-docx.spec.ts"
Task: "T018 [US1] fidelity fixtures in tests/fidelity/fixtures/us1-core-fidelity.md"

# Parallel frontend wiring after backend routes are stable
Task: "T026 [US1] upload flow in frontend/src/features/upload/UploadConvertPage.tsx"
Task: "T027 [US1] polling hook in frontend/src/features/upload/useConversionStatus.ts"
```

## Parallel Example: User Story 2

```bash
# Parallel preview/warnings tests
Task: "T028 [US2] contract tests in tests/contract/conversions.preview-warnings.spec.ts"
Task: "T029 [US2] integration test in tests/integration/us2-preview-refresh.spec.ts"
Task: "T030 [US2] warning test in tests/integration/us2-fidelity-warning.spec.ts"

# Parallel UI modules after layout engine is ready
Task: "T035 [US2] preview pane in frontend/src/features/preview/PreviewPane.tsx"
Task: "T036 [US2] warnings panel in frontend/src/features/fidelity-warnings/FidelityWarningsPanel.tsx"
Task: "T038 [US2] dragon runtime in frontend/src/features/dragon-pointer/dragonPointerRuntime.ts"
```

## Parallel Example: User Story 3

```bash
# Parallel backend resilience routes
Task: "T042 [US3] retry route in backend/src/api/routes/conversions/retryRoute.ts"
Task: "T043 [US3] cancel route in backend/src/api/routes/conversions/cancelRoute.ts"
Task: "T044 [US3] error classification service in backend/src/services/conversion/conversionErrorService.ts"
```

---

## Implementation Strategy

### MVP First (US1 Only)

1. Complete Phase 1 (Setup)
2. Complete Phase 2 (Foundational)
3. Complete Phase 3 (US1)
4. Validate US1 independent test and DOCX fidelity baseline
5. Demo/deploy MVP

### Incremental Delivery

1. Foundation complete (Phases 1-2)
2. Deliver US1 (core conversion)
3. Deliver US2 (dynamic preview + warnings + Dragon mode)
4. Deliver US3 (error recovery + retry/cancel)
5. Finalize polish and cross-cutting quality gates

### Suggested MVP Scope

- **MVP**: Phase 1 + Phase 2 + Phase 3 (US1)
- Defer US2 Dragon mode and US3 advanced recovery until core conversion fidelity is validated
