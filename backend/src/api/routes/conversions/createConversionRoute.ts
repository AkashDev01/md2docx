import type { Request, Response, NextFunction, Router } from "express";
import multer from "multer";
import type { ConversionAccepted, DiagramTheme } from "../../../../../shared/types/conversion.js";
import { HttpError } from "../../middleware/errorHandler.js";
import type { SessionStore } from "../../../lib/storage/sessionStore.js";
import {
  createQueuedConversion,
  runConversionPipeline,
} from "../../../services/conversion/conversionPipelineService.js";
import { MarkdownValidationError } from "../../../lib/validation/markdownValidation.js";
import { DEFAULT_MAX_MARKDOWN_BYTES } from "../../../lib/validation/markdownValidation.js";

export interface CreateConversionRouteDeps {
  sessionStore: SessionStore;
}

const DIAGRAM_THEMES: DiagramTheme[] = ["default", "neutral", "dark", "forest"];

function parseDiagramTheme(raw: unknown): DiagramTheme {
  if (typeof raw === "string" && DIAGRAM_THEMES.includes(raw as DiagramTheme)) {
    return raw as DiagramTheme;
  }
  return "default";
}

function parseBool(raw: unknown, defaultValue: boolean): boolean {
  if (raw === undefined || raw === null || raw === "") {
    return defaultValue;
  }
  if (typeof raw === "boolean") {
    return raw;
  }
  const s = String(raw).toLowerCase();
  if (s === "true" || s === "1" || s === "yes") return true;
  if (s === "false" || s === "0" || s === "no") return false;
  return defaultValue;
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

export function createConversionsUpload(): multer.Multer {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: DEFAULT_MAX_MARKDOWN_BYTES },
  });
}

/**
 * POST / — multipart `file` plus optional fidelity / preview / theme fields.
 */
export function registerCreateConversionRoute(router: Router, deps: CreateConversionRouteDeps): void {
  const upload = createConversionsUpload();

  router.post(
    "/",
    (req: Request, res: Response, next: NextFunction) => {
      upload.single("file")(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          next(
            new HttpError(
              413,
              "file_too_large",
              `File exceeds maximum size of ${DEFAULT_MAX_MARKDOWN_BYTES} bytes`
            )
          );
          return;
        }
        next(err);
      });
    },
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          throw new HttpError(400, "missing_file", "Multipart field `file` is required");
        }

        const strictFidelity = parseBool(req.body?.strictFidelity, true);
        const generatePreview = parseBool(req.body?.generatePreview, true);
        const diagramTheme = parseDiagramTheme(req.body?.diagramTheme);

        const { conversionId } = await createQueuedConversion(deps.sessionStore, {
          sessionId: req.sessionId,
          originalFileName: req.file.originalname,
          fileBuffer: req.file.buffer,
          strictFidelity,
          generatePreview,
          diagramTheme,
        });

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
        if (err instanceof MarkdownValidationError) {
          const status = err.code === "file_too_large" ? 413 : 400;
          next(new HttpError(status, err.code, err.message));
          return;
        }
        next(err);
      }
    }
  );
}
