import type { Request, Response, NextFunction, Router } from "express";

import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import {
  readConversionJob,
  readStoredPreview,
} from "../../../services/conversion/conversionPipelineService.js";

export interface PreviewRouteDeps {
  sessionStore: SessionStore;
}

/**
 * GET /:conversionId/preview — file-backed preview JSON; 409 until generated when preview is enabled.
 */
export function registerPreviewRoute(router: Router, deps: PreviewRouteDeps): void {
  router.get("/:conversionId/preview", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const job = await readConversionJob(deps.sessionStore, req.sessionId, conversionId);
      if (!job || job.sessionId !== req.sessionId) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      if (!job.generatePreview) {
        throw new HttpError(409, "preview_disabled", "Preview generation was disabled for this conversion");
      }
      const payload = await readStoredPreview(deps.sessionStore, req.sessionId, conversionId);
      if (!payload) {
        throw new HttpError(409, "preview_not_ready", "Preview is not available yet");
      }
      res.status(200).json(payload);
    } catch (err) {
      next(err);
    }
  });
}
