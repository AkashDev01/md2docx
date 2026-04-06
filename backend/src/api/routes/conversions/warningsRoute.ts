import type { Request, Response, NextFunction, Router } from "express";

import type { ConversionWarningsResponse } from "../../../../../shared/types/conversion.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import { readConversionJob } from "../../../services/conversion/conversionPipelineService.js";

export interface WarningsRouteDeps {
  sessionStore: SessionStore;
}

/**
 * GET /:conversionId/warnings — current fidelity warnings from the job record (in-memory/file-backed job.json).
 */
export function registerWarningsRoute(router: Router, deps: WarningsRouteDeps): void {
  router.get("/:conversionId/warnings", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const job = await readConversionJob(deps.sessionStore, req.sessionId, conversionId);
      if (!job || job.sessionId !== req.sessionId) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      const body: ConversionWarningsResponse = {
        conversionId: job.conversionId,
        warnings: job.warnings ?? [],
      };
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  });
}
