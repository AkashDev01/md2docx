import {
  createConversionSessionStore,
  runConversionPipeline,
} from "../services/conversion/conversionPipelineService.js";

export interface ConversionWorkerOptions {
  /** Optional correlation id for logs. */
  conversionId?: string;
  sessionId?: string;
}

function log(stage: string, message: string, extra?: Record<string, unknown>): void {
  const payload = { stage, message, ...extra };
  console.log(`[conversion-worker] ${JSON.stringify(payload)}`);
}

/**
 * Executes the conversion pipeline for a queued job (same path as the HTTP-triggered worker).
 */
export async function runConversionJob(options?: ConversionWorkerOptions): Promise<void> {
  const conversionId = options?.conversionId;
  const sessionId = options?.sessionId;
  if (!conversionId || !sessionId) {
    log("skip", "Missing sessionId or conversionId; nothing to run", {
      conversionId,
      sessionId,
    });
    return;
  }

  log("start", "Worker run started", { conversionId, sessionId });
  const sessionStore = createConversionSessionStore();
  await runConversionPipeline(sessionId, conversionId, { sessionStore });
  log("done", "Worker run finished", { conversionId, sessionId });
}
