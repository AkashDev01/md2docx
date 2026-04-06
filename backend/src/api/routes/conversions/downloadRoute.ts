import type { Request, Response, NextFunction, Router } from "express";

import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import { readConversionJob } from "../../../services/conversion/conversionPipelineService.js";
import {
  isDownloadAuthorized,
  readOutputDocumentRecord,
} from "../../../services/conversion/outputDocumentRepository.js";

export interface DownloadRouteDeps {
  sessionStore: SessionStore;
}

/**
 * GET /:conversionId/download — stream DOCX when the job completed for this session.
 * Optional `?token=` must match the persisted download token when supplied.
 */
export function registerDownloadRoute(router: Router, deps: DownloadRouteDeps): void {
  router.get("/:conversionId/download", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conversionId = Array.isArray(req.params.conversionId)
        ? req.params.conversionId[0]!
        : req.params.conversionId;
      const job = await readConversionJob(deps.sessionStore, req.sessionId, conversionId);
      if (!job || job.sessionId !== req.sessionId) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      if (job.status !== "completed" || !job.outputReady) {
        throw new HttpError(
          409,
          "conversion_not_complete",
          "Conversion output is not ready yet"
        );
      }
      const record = await readOutputDocumentRecord(
        deps.sessionStore,
        req.sessionId,
        conversionId
      );
      if (!record) {
        throw new HttpError(404, "not_found", "Resource not found");
      }
      const queryToken = typeof req.query.token === "string" ? req.query.token : undefined;
      if (!isDownloadAuthorized(record, queryToken)) {
        throw new HttpError(403, "forbidden", "Invalid download token");
      }
      const buf = await deps.sessionStore.readFile(req.sessionId, record.relativeFilePath);
      const filename = record.fileName.replace(/[^\w.\- ]+/g, "_");
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.status(200).send(buf);
    } catch (err) {
      next(err);
    }
  });
}
