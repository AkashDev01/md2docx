import { randomUUID } from "node:crypto";
import { Router } from "express";

import { registerCancelRoute } from "./conversions/cancelRoute.js";
import { registerConversionStatusRoute } from "./conversions/conversionStatusRoute.js";
import { registerCreateConversionRoute } from "./conversions/createConversionRoute.js";
import { registerDownloadRoute } from "./conversions/downloadRoute.js";
import { registerPreviewRoute } from "./conversions/previewRoute.js";
import { registerRetryRoute } from "./conversions/retryRoute.js";
import { registerWarningsRoute } from "./conversions/warningsRoute.js";
import { createConversionSessionStore } from "../../services/conversion/conversionPipelineService.js";
import { isValidSessionSegment } from "../../lib/storage/sessionStore.js";

/**
 * Main API router. Mount at `/api/v1` (or root) from the application bootstrap.
 */
export function createApiRouter(): Router {
  const router = Router();
  const sessionStore = createConversionSessionStore();

  router.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  router.use((req, res, next) => {
    const headerId = req.header("x-session-id")?.trim();
    const sessionId =
      headerId && isValidSessionSegment(headerId) ? headerId : randomUUID();
    req.sessionId = sessionId;
    res.setHeader("X-Session-Id", sessionId);
    next();
  });

  const conversions = Router();
  registerDownloadRoute(conversions, { sessionStore });
  registerPreviewRoute(conversions, { sessionStore });
  registerWarningsRoute(conversions, { sessionStore });
  registerRetryRoute(conversions, { sessionStore });
  registerCancelRoute(conversions, { sessionStore });
  registerConversionStatusRoute(conversions, { sessionStore });
  registerCreateConversionRoute(conversions, { sessionStore });
  router.use("/conversions", conversions);

  return router;
}
