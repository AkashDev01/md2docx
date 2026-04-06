import type { Request, Response, NextFunction, Router } from "express";

import type { ConversionStatusResponse } from "../../../../../shared/types/conversion.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import { cancelConversionForSession } from "../../../services/conversion/conversionPipelineService.js";

export interface CancelRouteDeps {
  sessionStore: SessionStore;
}

/**
 * DELETE /:conversionId — accepts cancellation for in-flight jobs; idempotent for terminal states except completed.
 */
export function registerCancelRoute(router: Router, deps: CancelRouteDeps): void {
  router.delete("/:conversionId", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const outcome = await cancelConversionForSession(deps.sessionStore, req.sessionId, conversionId);
      if (outcome.ok === false) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      const job = outcome.job;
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
      res.status(202).json(body);
    } catch (err) {
      next(err);
    }
  });
}
