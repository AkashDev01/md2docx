# Data Model: Markdown to DOCX Fidelity Converter

## Entity Relationship Overview

- One `MarkdownDocument` creates one or more `ConversionJob` records (retries included).
- One `ConversionJob` may produce many `DiagramAsset` and `FidelityWarning` records.
- One `ConversionJob` produces zero or one `OutputDocument`.
- One `ConversionJob` can generate one or more `PreviewSnapshot` records over time.

## Entities

### 1) MarkdownDocument

Represents the uploaded markdown source for a conversion session.

**Fields**:

- `documentId` (string, immutable): unique identifier
- `sessionId` (string): browser/app session owner
- `originalFileName` (string): uploaded file name
- `contentType` (string): validated MIME/content classification
- `sizeBytes` (integer): source file size
- `contentHash` (string): deterministic hash for dedupe/caching
- `rawMarkdown` (string): normalized markdown content
- `createdAt` (datetime)
- `expiresAt` (datetime)

**Validation rules**:

- Extension must be `.md` or markdown-equivalent content.
- File must be non-empty and within configured size limit.
- `rawMarkdown` must be valid UTF-8/Unicode text.

### 2) ConversionJob

Tracks one conversion attempt from markdown input to DOCX output.

**Fields**:

- `conversionId` (string, immutable): unique identifier
- `documentId` (string, FK -> `MarkdownDocument.documentId`)
- `status` (enum): `queued | preprocessing | converting | completed | failed | cancelled`
- `requestedAt` (datetime)
- `startedAt` (datetime, nullable)
- `completedAt` (datetime, nullable)
- `failureCode` (string, nullable)
- `failureMessage` (string, nullable)
- `retryOfConversionId` (string, nullable)
- `fidelityScore` (number, nullable): optional aggregate score for benchmark/testing

**Validation rules**:

- `startedAt` must be >= `requestedAt`.
- `completedAt` required for terminal states (`completed`, `failed`, `cancelled`).
- `failureCode` and `failureMessage` required when `status = failed`.

### 3) DiagramAsset

Represents a rendered artifact for a Mermaid block discovered in markdown.

**Fields**:

- `diagramAssetId` (string, immutable)
- `conversionId` (string, FK -> `ConversionJob.conversionId`)
- `sourceBlockIndex` (integer): source mermaid block sequence number
- `sourceHash` (string): hash of mermaid source block
- `svgPath` (string, nullable)
- `pngFallbackPath` (string, nullable)
- `renderStatus` (enum): `rendered | fallback_rendered | failed`
- `renderError` (string, nullable)
- `createdAt` (datetime)

**Validation rules**:

- `sourceBlockIndex` unique per `conversionId`.
- `svgPath` required when `renderStatus` is `rendered` or `fallback_rendered`.
- `renderError` required when `renderStatus = failed`.

### 4) PreviewSnapshot

Captures a preview state generated for user validation before export.

**Fields**:

- `previewId` (string, immutable)
- `conversionId` (string, FK -> `ConversionJob.conversionId`)
- `viewportWidth` (number)
- `lineHeight` (number)
- `lineCount` (integer)
- `layoutHeight` (number)
- `generatedAt` (datetime)
- `hasWarnings` (boolean)

**Validation rules**:

- `viewportWidth` and `lineHeight` must be positive.
- `lineCount` and `layoutHeight` must be non-negative.

### 5) OutputDocument

Represents the generated downloadable DOCX file.

**Fields**:

- `outputId` (string, immutable)
- `conversionId` (string, FK -> `ConversionJob.conversionId`, unique)
- `fileName` (string)
- `filePath` (string)
- `sizeBytes` (integer)
- `checksum` (string)
- `createdAt` (datetime)
- `expiresAt` (datetime)
- `downloadToken` (string)

**Validation rules**:

- Exactly one `OutputDocument` per successful `ConversionJob`.
- `downloadToken` must be session-scoped and time-bounded.

### 6) FidelityWarning

Represents a non-fatal fidelity or compatibility warning.

**Fields**:

- `warningId` (string, immutable)
- `conversionId` (string, FK -> `ConversionJob.conversionId`)
- `severity` (enum): `info | warning | high`
- `category` (enum): `mermaid | table | style | indentation | unicode | asset | unknown`
- `sourceLocation` (string): markdown section/block locator
- `message` (string): user-facing warning
- `fallbackApplied` (boolean)
- `createdAt` (datetime)

**Validation rules**:

- `message` must be actionable and human-readable.
- `sourceLocation` required for all non-global warnings.

## State Transitions

### ConversionJob

| Current State | Event | Next State | Notes |
|---|---|---|---|
| `queued` | Worker picks job | `preprocessing` | Parse markdown, detect mermaid blocks |
| `preprocessing` | Mermaid/assets prepared | `converting` | Proceed to DOCX conversion |
| `preprocessing` | Fatal preprocessing error | `failed` | Capture error and warnings |
| `converting` | DOCX generated | `completed` | Create `OutputDocument` |
| `converting` | Conversion error | `failed` | Capture failure metadata |
| `failed` | User retries | `queued` | New job with `retryOfConversionId` |
| any non-terminal | User cancels | `cancelled` | Best-effort stop |

## Data Retention Model

- All entities are session-scoped for v1.
- Expiration policy applies to source files, generated assets, and DOCX outputs.
- Download extends user access only through explicit tokenized retrieval, not permanent storage.
