import path from "node:path";
import { randomUUID } from "node:crypto";

import { checkBinaries } from "../../lib/tooling/checkBinaries.js";
import { SessionStore } from "../../lib/storage/sessionStore.js";
import {
  recordConversionPipelineDurationMs,
  recordPreviewGenerationDurationMs,
  withTimingMs,
} from "../../lib/observability/metrics.js";
import type { DiagramTheme, PreviewResponse } from "../../../../shared/types/conversion.js";
import type { FidelityWarning } from "../../../../shared/types/fidelityWarning.js";
import { ingestMarkdownDocument } from "./markdownIngestionService.js";
import { renderMermaidBlocks } from "../mermaid/mermaidRenderService.js";
import { exportMarkdownToDocx } from "../export/pandocDocxService.js";
import {
  persistOutputDocument,
  type OutputDocumentRecord,
} from "./outputDocumentRepository.js";
import {
  assertTransition,
  isTerminalStatus,
  tryTransition,
  type JobStatus,
} from "./jobStateMachine.js";
import {
  MD2DOCX_TEST_FORCE_CONVERSION_FAILURE,
  classifyConversionFailure,
} from "./conversionErrorService.js";
import {
  buildPreviewResponseFromMarkdown,
  previewPayloadRelativePath,
} from "./previewGenerationService.js";

export interface ConversionPipelineDeps {
  sessionStore: SessionStore;
}

export interface ConversionJobRecord {
  conversionId: string;
  sessionId: string;
  documentId: string;
  status: JobStatus;
  requestedAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  failure?: { code?: string; message?: string } | null;
  warningCount: number;
  warnings: FidelityWarning[];
  outputReady: boolean;
  originalFileName: string;
  strictFidelity: boolean;
  generatePreview: boolean;
  diagramTheme: DiagramTheme;
  downloadToken?: string;
  outputFileName?: string;
  retryCount?: number;
}

export function createConversionSessionStore(): SessionStore {
  const root =
    process.env.MD2DOCX_STORAGE_ROOT ?? path.join(process.cwd(), "data", "sessions");
  return new SessionStore({ rootDir: root });
}

function jobRelativePath(conversionId: string): string {
  return `conversions/${conversionId}/job.json`;
}

export async function readConversionJob(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<ConversionJobRecord | null> {
  try {
    const raw = await store.readFile(sessionId, jobRelativePath(conversionId));
    return JSON.parse(raw.toString("utf8")) as ConversionJobRecord;
  } catch {
    return null;
  }
}

async function writeConversionJob(
  store: SessionStore,
  sessionId: string,
  job: ConversionJobRecord
): Promise<void> {
  await store.writeFile(sessionId, jobRelativePath(job.conversionId), JSON.stringify(job, null, 2));
}

async function isJobCancelledOnDisk(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<boolean> {
  const latest = await readConversionJob(store, sessionId, conversionId);
  return latest?.status === "cancelled";
}

async function markFailed(
  store: SessionStore,
  sessionId: string,
  conversionId: string,
  code: string,
  message: string
): Promise<void> {
  if (await isJobCancelledOnDisk(store, sessionId, conversionId)) {
    return;
  }
  const job = await readConversionJob(store, sessionId, conversionId);
  if (!job || isTerminalStatus(job.status)) {
    return;
  }
  const next = tryTransition(job.status, "failed");
  if (!next) {
    return;
  }
  job.status = "failed";
  job.completedAt = new Date().toISOString();
  job.failure = { code, message };
  job.outputReady = false;
  await writeConversionJob(store, sessionId, job);
}

export type CancelConversionResult =
  | { ok: true; job: ConversionJobRecord }
  | { ok: false; reason: "not_found" };

/**
 * Marks a non-terminal job cancelled, or returns the current job for idempotent / conflict handling.
 */
export async function cancelConversionForSession(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<CancelConversionResult> {
  const job = await readConversionJob(store, sessionId, conversionId);
  if (!job || job.sessionId !== sessionId) {
    return { ok: false, reason: "not_found" };
  }
  if (isTerminalStatus(job.status)) {
    return { ok: true, job };
  }
  const next = tryTransition(job.status, "cancelled");
  if (!next) {
    return { ok: true, job };
  }
  job.status = "cancelled";
  job.completedAt = new Date().toISOString();
  job.failure = null;
  job.outputReady = false;
  await writeConversionJob(store, sessionId, job);
  return { ok: true, job };
}

export type RetryConversionResult =
  | { ok: true; job: ConversionJobRecord }
  | { ok: false; reason: "not_found" | "not_retryable" };

/**
 * Clears derived artifacts and returns a failed job to `queued` for another pipeline run.
 */
export async function resetFailedConversionForRetry(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<RetryConversionResult> {
  const job = await readConversionJob(store, sessionId, conversionId);
  if (!job || job.sessionId !== sessionId) {
    return { ok: false, reason: "not_found" };
  }
  if (job.status !== "failed") {
    return { ok: false, reason: "not_retryable" };
  }

  const base = `conversions/${conversionId}`;
  await store.removeUnderSession(sessionId, `${base}/work`).catch(() => undefined);
  await store.removeUnderSession(sessionId, `${base}/output`).catch(() => undefined);
  await store.removeUnderSession(sessionId, `${base}/preview`).catch(() => undefined);

  job.status = "queued";
  job.startedAt = null;
  job.completedAt = null;
  job.failure = null;
  job.warnings = [];
  job.warningCount = 0;
  job.outputReady = false;
  job.downloadToken = undefined;
  job.outputFileName = undefined;
  job.retryCount = (job.retryCount ?? 0) + 1;
  await writeConversionJob(store, sessionId, job);
  return { ok: true, job };
}

export async function readStoredPreview(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<PreviewResponse | null> {
  try {
    const raw = await store.readFile(sessionId, previewPayloadRelativePath(conversionId));
    return JSON.parse(raw.toString("utf8")) as PreviewResponse;
  } catch {
    return null;
  }
}

/**
 * Runs queued → preprocessing → converting → completed (or failed) for a single conversion id.
 */
export async function runConversionPipeline(
  sessionId: string,
  conversionId: string,
  deps: ConversionPipelineDeps
): Promise<void> {
  const { sessionStore: store } = deps;
  const pipelineStarted = performance.now();

  try {
    const job = await readConversionJob(store, sessionId, conversionId);
    if (!job) {
      return;
    }
    if (job.status !== "queued") {
      return;
    }

    const binaries = await checkBinaries();
    const pandocAvailable = binaries.pandoc.ok;
    const mmdcAvailable = binaries.mmdc.ok;

    if (await isJobCancelledOnDisk(store, sessionId, conversionId)) {
      return;
    }

    job.status = assertTransition(job.status, "preprocessing");
    job.startedAt = new Date().toISOString();
    await writeConversionJob(store, sessionId, job);

    const rawPath = `conversions/${conversionId}/source/raw.md`;
    const rawBuf = await store.readFile(sessionId, rawPath);
    const ingestion = ingestMarkdownDocument(job.documentId, rawBuf, job.originalFileName);
    const normalizedPath = `conversions/${conversionId}/source/normalized.md`;
    await store.writeFile(sessionId, normalizedPath, ingestion.normalizedMarkdown);

    if (
      ingestion.normalizedMarkdown.includes(MD2DOCX_TEST_FORCE_CONVERSION_FAILURE) &&
      (job.retryCount ?? 0) === 0
    ) {
      throw new Error("forced_conversion_failure_for_retry_validation");
    }

    if (job.generatePreview) {
      const { result: previewPayload, ms: previewMs } = await withTimingMs(async () =>
        buildPreviewResponseFromMarkdown(
          conversionId,
          ingestion.normalizedMarkdown,
          job.warnings.length > 0
        )
      );
      recordPreviewGenerationDurationMs(previewMs);
      await store.writeFile(
        sessionId,
        previewPayloadRelativePath(conversionId),
        JSON.stringify(previewPayload, null, 2)
      );
    }

    if (await isJobCancelledOnDisk(store, sessionId, conversionId)) {
      return;
    }

    const mermaidOutcome = await renderMermaidBlocks(ingestion.normalizedMarkdown, {
      sessionStore: store,
      sessionId,
      conversionId,
      diagramTheme: job.diagramTheme,
      mmdcAvailable,
    });

    const preparedPath = `conversions/${conversionId}/work/prepared.md`;
    await store.writeFile(sessionId, preparedPath, mermaidOutcome.markdown);

    const diskJob = await readConversionJob(store, sessionId, conversionId);
    if (!diskJob || diskJob.status === "cancelled") {
      return;
    }

    diskJob.status = assertTransition(diskJob.status, "converting");
    diskJob.warnings = [...diskJob.warnings, ...mermaidOutcome.warnings];
    diskJob.warningCount = diskJob.warnings.length;
    await writeConversionJob(store, sessionId, diskJob);

    if (diskJob.generatePreview) {
      const { ms: previewMs } = await withTimingMs(async () => {
        const refreshed = buildPreviewResponseFromMarkdown(
          conversionId,
          mermaidOutcome.markdown,
          diskJob.warnings.length > 0
        );
        await store.writeFile(
          sessionId,
          previewPayloadRelativePath(conversionId),
          JSON.stringify(refreshed, null, 2)
        );
      });
      recordPreviewGenerationDurationMs(previewMs);
    }

    if (await isJobCancelledOnDisk(store, sessionId, conversionId)) {
      return;
    }

    const refDoc =
      process.env.PANDOC_REFERENCE_DOC && process.env.PANDOC_REFERENCE_DOC.length > 0
        ? process.env.PANDOC_REFERENCE_DOC
        : null;

    const exportOutcome = await exportMarkdownToDocx({
      sessionStore: store,
      sessionId,
      conversionId,
      preparedMarkdownRelativePath: preparedPath,
      pandocAvailable,
      referenceDocPath: refDoc,
    });

    const baseName = diskJob.originalFileName.replace(/\.[^.]+$/, "") || "export";
    const suggestedName = `${baseName}.docx`;
    const outputRecord: OutputDocumentRecord = await persistOutputDocument(store, sessionId, {
      conversionId,
      docxRelativePath: exportOutcome.outputRelativePath,
      suggestedDownloadName: suggestedName,
    });

    const latest = await readConversionJob(store, sessionId, conversionId);
    if (!latest || latest.status === "cancelled") {
      return;
    }
    latest.status = assertTransition(latest.status, "completed");
    latest.completedAt = new Date().toISOString();
    latest.warnings = [...latest.warnings, ...exportOutcome.warnings];
    latest.warningCount = latest.warnings.length;
    latest.outputReady = true;
    latest.failure = null;
    latest.downloadToken = outputRecord.downloadToken;
    latest.outputFileName = outputRecord.fileName;

    if (latest.generatePreview) {
      const { ms: previewMs } = await withTimingMs(async () => {
        const finalPreview = buildPreviewResponseFromMarkdown(
          conversionId,
          mermaidOutcome.markdown,
          latest.warnings.length > 0
        );
        await store.writeFile(
          sessionId,
          previewPayloadRelativePath(conversionId),
          JSON.stringify(finalPreview, null, 2)
        );
      });
      recordPreviewGenerationDurationMs(previewMs);
    }

    await writeConversionJob(store, sessionId, latest);
  } catch (err) {
    const classified = classifyConversionFailure(err);
    await markFailed(store, sessionId, conversionId, classified.code, classified.message);
  } finally {
    recordConversionPipelineDurationMs(Math.round(performance.now() - pipelineStarted));
  }
}

export interface NewConversionParams {
  sessionId: string;
  originalFileName: string;
  fileBuffer: Buffer;
  strictFidelity: boolean;
  generatePreview: boolean;
  diagramTheme: DiagramTheme;
}

export interface NewConversionResult {
  conversionId: string;
  job: ConversionJobRecord;
}

/**
 * Creates a queued job, persists raw markdown, and returns identifiers for async processing.
 */
export async function createQueuedConversion(
  store: SessionStore,
  params: NewConversionParams
): Promise<NewConversionResult> {
  const conversionId = randomUUID();
  const documentId = randomUUID();
  await store.ensureSession(params.sessionId);

  const ingestion = ingestMarkdownDocument(documentId, params.fileBuffer, params.originalFileName);

  const job: ConversionJobRecord = {
    conversionId,
    sessionId: params.sessionId,
    documentId: ingestion.documentId,
    status: "queued",
    requestedAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
    failure: null,
    warningCount: 0,
    warnings: [],
    outputReady: false,
    originalFileName: params.originalFileName,
    strictFidelity: params.strictFidelity,
    generatePreview: params.generatePreview,
    diagramTheme: params.diagramTheme,
    retryCount: 0,
  };

  const rawPath = `conversions/${conversionId}/source/raw.md`;
  await store.writeFile(params.sessionId, rawPath, ingestion.normalizedMarkdown);
  await writeConversionJob(store, params.sessionId, job);

  return { conversionId, job };
}
