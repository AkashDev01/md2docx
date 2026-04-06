import type { Request, Response, NextFunction, Router } from "express";

import type { ConversionStatusResponse } from "../../../../../shared/types/conversion.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import { readConversionJob } from "../../../services/conversion/conversionPipelineService.js";

export interface ConversionStatusRouteDeps {
  sessionStore: SessionStore;
}

/**
 * GET /:conversionId — current job status for the caller session.
 */
export function registerConversionStatusRoute(router: Router, deps: ConversionStatusRouteDeps): void {
  router.get("/:conversionId", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const job = await readConversionJob(deps.sessionStore, req.sessionId, conversionId);
      if (!job || job.sessionId !== req.sessionId) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      const body: ConversionStatusResponse = {
        conversionId: job.conversionId,
        status: job.status,
        requestedAt: job.requestedAt,
        startedAt: job.startedAt ?? null,
        completedAt: job.completedAt ?? null,
        outputReady: job.outputReady,
        warningCount: job.warningCount,
        failure: job.failure ?? null,
      };
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  });
}
