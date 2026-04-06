# Fidelity benchmark summary

This report captures the executed fidelity-oriented validation for the current repository state.

## Benchmark corpus

- `tests/fidelity/fixtures/us1-core-fidelity.md`
- baseline: `tests/fidelity/baselines/us1-core-fidelity.json`

The corpus covers:

- heading hierarchy
- list and indentation structure
- table syntax
- fenced code blocks
- Mermaid fences
- emphasis markers

## Executed checks

| Suite | Command | Result |
|---|---|---|
| Full suite | `npm test` | PASS (10 files, 23 tests) |
| Contract | `npm run test:contract` | PASS (4 files, 15 tests) |
| Integration | `npm run test:integration` | PASS (4 files, 6 tests) |
| E2E | `npm run test:e2e` | PASS (1 file, 1 test) |
| Fidelity | `npm run test:fidelity` | PASS (1 file, 1 test) |

## Observed fidelity behavior

- DOCX output is downloadable with Word MIME type after completed conversions.
- Broken Mermaid content produces warnings while allowing successful completion through fallback behavior.
- Preview and warnings endpoints return contract-compliant payloads for converted documents.
- Retry recovery path (forced failure marker) reaches `failed -> queued -> completed` as expected.

## Environment used

- Node.js 20+
- Vitest test runner
- Backend fallback path supports environments without Pandoc/Mermaid binaries; binaries improve fidelity quality.
