import { JobStateTransitionError } from "./jobStateMachine.js";
import { MarkdownValidationError } from "../../lib/validation/markdownValidation.js";

export const MD2DOCX_TEST_FORCE_CONVERSION_FAILURE = "<!-- MD2DOCX_TEST_FORCE_CONVERSION_FAILURE -->";

export interface ClassifiedConversionError {
  code: string;
  message: string;
}

/**
 * Maps thrown values from the conversion pipeline into stable client-facing codes and messages.
 */
export function classifyConversionFailure(err: unknown): ClassifiedConversionError {
  if (err instanceof MarkdownValidationError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof JobStateTransitionError) {
    return {
      code: "invalid_job_state",
      message: "Conversion job is in an unexpected state; try creating a new conversion.",
    };
  }
  if (err && typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string") {
    const code = (err as { code: string }).code;
    if (code === "ENOENT") {
      return {
        code: "storage_read_error",
        message: "A required file was missing during conversion.",
      };
    }
  }
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("forced_conversion_failure_for_retry_validation")) {
    return {
      code: "forced_test_failure",
      message: "Conversion failed by test marker; retry to validate recovery.",
    };
  }

  if (lower.includes("pandoc") || lower.includes("spawn")) {
    return {
      code: "export_failed",
      message:
        "Document export failed. Ensure Pandoc is installed and the markdown is valid for DOCX output.",
    };
  }
  if (lower.includes("mmdc") || lower.includes("mermaid")) {
    return {
      code: "diagram_render_failed",
      message: "One or more Mermaid diagrams could not be rendered. Check diagram syntax or Mermaid CLI setup.",
    };
  }
  if (lower.includes("timeout") || lower.includes("timed out")) {
    return {
      code: "operation_timeout",
      message: "A conversion step took too long and was stopped.",
    };
  }
  if (lower.includes("eacces") || lower.includes("permission")) {
    return {
      code: "storage_permission_error",
      message: "The server could not read or write conversion files.",
    };
  }
  if (lower.includes("enospace") || lower.includes("space")) {
    return {
      code: "storage_full",
      message: "Not enough disk space to complete conversion.",
    };
  }

  return {
    code: "pipeline_error",
    message: process.env.NODE_ENV === "production" ? "Conversion failed." : raw,
  };
}
