import type { Request, Response, NextFunction, Router } from "express";

import type { ConversionAccepted } from "../../../../../shared/types/conversion.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import {
  resetFailedConversionForRetry,
  runConversionPipeline,
} from "../../../services/conversion/conversionPipelineService.js";

export interface RetryRouteDeps {
  sessionStore: SessionStore;
}

function publicBaseUrl(req: Request): string {
  const host = req.get("host") ?? "localhost";
  return `${req.protocol}://${host}`;
}

function buildLinks(req: Request, conversionId: string) {
  const base = `${publicBaseUrl(req)}/api/v1/conversions/${conversionId}`;
  return {
    self: base,
    preview: `${base}/preview`,
    warnings: `${base}/warnings`,
    download: `${base}/download`,
  };
}

/**
 * POST /:conversionId/retry — resets a failed job to queued and schedules the pipeline.
 */
export function registerRetryRoute(router: Router, deps: RetryRouteDeps): void {
  router.post("/:conversionId/retry", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const outcome = await resetFailedConversionForRetry(deps.sessionStore, req.sessionId, conversionId);
      if (outcome.ok === false) {
        if (outcome.reason === "not_found") {
          throw new HttpError(404, "not_found", "Resource not found");
        }
        throw new HttpError(
          409,
          "conversion_not_retryable",
          "Only failed conversions can be retried"
        );
      }

      const sessionStore = deps.sessionStore;
      setImmediate(() => {
        void runConversionPipeline(req.sessionId, conversionId, { sessionStore }).catch(() => {
          /* terminal state recorded in pipeline */
        });
      });

      const body: ConversionAccepted = {
        conversionId,
        status: "queued",
        links: buildLinks(req, conversionId),
      };
      res.status(202).json(body);
    } catch (err) {
      next(err);
    }
  });
}
