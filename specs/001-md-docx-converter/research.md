# Phase 0 Research: Markdown to DOCX Fidelity Converter

**Feature**: `001-md-docx-converter`  
**Date**: 2026-04-03

## Research Scope

This research resolves the planning unknowns for:

1. Best free/open library stack for markdown to DOCX conversion
2. Best Mermaid-to-image pipeline for DOCX fidelity
3. Best implementation language considering Pretext feasibility
4. Practical approach to a Dragon-style pointer interaction powered by Pretext

## Decision 1: Canonical DOCX conversion engine

**Decision**: Use Pandoc as the canonical markdown-to-DOCX conversion engine, orchestrated by a TypeScript backend service.

**Rationale**:

- Pandoc officially supports both markdown input and DOCX output, and has mature cross-format conversion coverage.
- Pandoc provides style customization through `--reference-doc`, which is crucial for repeatable DOCX output fidelity.
- Pandoc is battle-tested and designed around a document AST pipeline plus filter extensibility, which is useful for pre-processing Mermaid/image content.
- Running Pandoc as an external process from Node preserves language consistency across the app while keeping conversion quality high.

**Alternatives considered**:

- **`remark-docx`**: Strong TypeScript-native option with plugin architecture and active releases, but Mermaid rendering plugin is browser-only, creating server-side constraints for reliable DOCX generation.
- **`markdown-docx`**: Convenient and MIT-licensed with browser+Node support, but less proven than Pandoc for strict, broad markdown fidelity edge cases.
- **`@m2d/core` + `@m2d/mermaid`**: Modular and promising plugin ecosystem, but smaller ecosystem maturity for high-fidelity production baselines; also MPL-2.0 licensing may affect distribution strategy.
- **Python-first pipelines (`python-docx`, custom HTML mapping)**: Flexible but high implementation effort and weaker direct markdown fidelity without additional layers.

## Decision 2: Mermaid diagram conversion pipeline

**Decision**: Pre-render Mermaid diagrams into image assets before DOCX generation, using Mermaid CLI as the primary renderer.

**Rationale**:

- Mermaid CLI (`mmdc`) can transform markdown files by extracting Mermaid blocks, rendering diagrams, and rewriting markdown to image references.
- This creates deterministic diagram artifacts that can be cached, validated, and reused across preview/export flows.
- For DOCX compatibility, store SVG as primary output and generate PNG fallback when downstream tooling/consumers require it.
- This decouples diagram rendering concerns from DOCX writer internals and improves observability for diagram-specific failures.

**Alternatives considered**:

- **Pandoc Mermaid filters**: Works, but introduces extra filter runtime/dependency management complexity and can be brittle in Windows setups.
- **Browser-only Mermaid rendering**: Good for live preview but weaker for deterministic backend export jobs.
- **Inline native-mermaid-in-docx concept**: Not viable; DOCX requires embeddable media rather than executable Mermaid syntax.

## Decision 3: Best implementation language

**Decision**: Use TypeScript end-to-end (frontend + backend orchestration).

**Rationale**:

- Pretext is a JavaScript/TypeScript library and fits directly into a TS frontend without interop overhead.
- Mermaid CLI and markdown processing ecosystems are strong in Node.
- A single language reduces integration complexity, hiring overhead, and cognitive switching between UI and conversion services.
- Backend can still call best-in-class binaries (Pandoc, Mermaid CLI) while keeping application logic unified in TypeScript.

**Alternatives considered**:

- **Python + pypandoc**: Valid wrapper strategy, but still depends on external Pandoc and creates a dual-language architecture with a TS frontend using Pretext.
- **Haskell/native Pandoc integration**: High complexity for team velocity and product iteration.
- **Other backend languages (Go/Java/.NET)**: Possible, but offer fewer direct benefits for the required Pretext-centric frontend and Mermaid workflow.

## Decision 4: Pretext feasibility and role boundaries

**Decision**: Use Pretext for dynamic preview layout and interaction math, not as the conversion engine.

**Rationale**:

- Pretext is optimized for fast, deterministic multiline text measurement/layout without DOM reflow.
- Its APIs (`prepare`, `layout`, `prepareWithSegments`, `layoutWithLines`, `layoutNextLine`) match dynamic preview and interactive typography needs.
- Keeping Pretext in the preview layer and Pandoc in the export layer separates concerns cleanly: real-time UX vs. file-fidelity output.

**Alternatives considered**:

- **DOM/CSS measurement loops**: Higher reflow cost and less deterministic performance under heavy interaction.
- **Single engine for both preview and export**: Increases risk by conflating UI layout and DOCX serialization responsibilities.

## Decision 5: Dragon pointer integration approach

**Decision**: Build Dragon interaction as an optional canvas overlay module that reflows text visuals using Pretext-driven line layout and particle physics.

**Rationale**:

- The inspected Pretext playground implementation uses a canvas-first render loop, cursor tracking, segmented "dragon body" physics, and per-character particle updates.
- The interaction does not depend on CSS layout; it depends on measured text positions and continuous simulation state, which aligns with Pretext APIs.
- Keeping this module optional protects core conversion flow while allowing a differentiated interactive UI experience.

**Alternatives considered**:

- **Pure CSS pointer effects**: Cannot produce true text-flow deformation and particle-level interactions.
- **WebGL-only interaction stack**: More complex than needed for v1 and not required to validate product value.

## Decision 6: Fidelity and quality verification strategy

**Decision**: Use a corpus-based fidelity test strategy with automated and manual gates.

**Rationale**:

- High-fidelity conversion claims require repeatable measurement, not ad hoc checks.
- A fixed benchmark corpus can validate headings, tables, Mermaid diagrams, indentation depth, multilingual content, and warning behavior.
- Contract tests + golden-file regression checks reduce unnoticed quality drift.

**Alternatives considered**:

- **Manual QA only**: Insufficient for confidence at scale.
- **Pixel-perfect screenshot-only tests**: Helpful but too brittle as sole quality gate.

## Decision 7: Licensing and operational posture

**Decision**: Keep stack free/open with explicit licensing awareness and process-level isolation for external binaries.

**Rationale**:

- Pandoc is GPL-licensed; invoking it as an external process is operationally straightforward for this architecture.
- Core app dependencies for orchestration and UI can remain permissive-license packages where practical.
- License posture is documented early to avoid downstream distribution surprises.

**Alternatives considered**:

- **Closed/proprietary conversion APIs**: Reject due to cost, lock-in, and reduced control over fidelity internals.

## Resolved Clarifications

All planning unknowns from Technical Context are resolved; no `NEEDS CLARIFICATION` markers remain.

## Sources

- [Pandoc](https://pandoc.org/)
- [Pandoc User Guide](https://pandoc.org/MANUAL.html)
- [Pandoc GitHub](https://github.com/jgm/pandoc)
- [Mermaid CLI](https://github.com/mermaid-js/mermaid-cli)
- [Mermaid CLI package](https://www.npmjs.com/package/@mermaid-js/mermaid-cli)
- [Pandoc Mermaid filter](https://github.com/timofurrer/pandoc-mermaid-filter)
- [remark-docx](https://github.com/inokawa/remark-docx)
- [remark-docx package](https://www.npmjs.com/package/remark-docx)
- [markdown-docx](https://github.com/vace/markdown-docx)
- [pypandoc](https://pypi.org/project/pypandoc/)
- [python-docx docs](https://python-docx.readthedocs.io/en/latest/)
- [Pretext](https://github.com/chenglou/pretext.git)
- [Pretext Playground](https://pretext-playground.builderz.dev/)
