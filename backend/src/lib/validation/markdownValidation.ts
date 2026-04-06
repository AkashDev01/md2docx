import { TextDecoder } from "node:util";

export const DEFAULT_MAX_MARKDOWN_BYTES = 5 * 1024 * 1024;

export interface MarkdownFileMetaInput {
  fileName: string;
  sizeBytes: number;
}

export interface MarkdownValidationOptions {
  maxSizeBytes?: number;
  allowedExtensions?: readonly string[];
}

export class MarkdownValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "MarkdownValidationError";
    this.code = code;
  }
}

const DEFAULT_EXTENSIONS = [".md", ".markdown", ".mdown", ".mkd"] as const;

function normalizeExt(fileName: string): string {
  const lower = fileName.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return "";
  return lower.slice(dot);
}

/**
 * True if buffer is valid UTF-8 (no replacement on fatal decode).
 */
export function isValidUtf8(buffer: Buffer): boolean {
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    decoder.decode(buffer);
    return true;
  } catch {
    return false;
  }
}

/**
 * Rejects null bytes and non-printable control characters except common whitespace.
 */
export function hasBinaryOrNullContent(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0) return true;
    if (c < 32 && c !== 9 && c !== 10 && c !== 13) return true;
  }
  return false;
}

export function validateMarkdownFileMeta(
  input: MarkdownFileMetaInput,
  options?: MarkdownValidationOptions
): void {
  const max = options?.maxSizeBytes ?? DEFAULT_MAX_MARKDOWN_BYTES;
  const allowed = options?.allowedExtensions ?? [...DEFAULT_EXTENSIONS];

  if (!input.fileName || typeof input.fileName !== "string") {
    throw new MarkdownValidationError("invalid_file_name", "File name is required");
  }
  const ext = normalizeExt(input.fileName);
  const extOk = allowed.some((a) => a.toLowerCase() === ext);
  if (!extOk) {
    throw new MarkdownValidationError(
      "invalid_extension",
      `Expected markdown extension, got "${ext || "(none)"}"`
    );
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    throw new MarkdownValidationError("empty_or_invalid_size", "Markdown file must be non-empty");
  }
  if (input.sizeBytes > max) {
    throw new MarkdownValidationError(
      "file_too_large",
      `File exceeds maximum size of ${max} bytes`
    );
  }
}

/**
 * Validates UTF-8 decoding and basic text safety for uploaded markdown bytes.
 */
export function validateMarkdownContent(
  buffer: Buffer,
  fileName: string,
  options?: MarkdownValidationOptions
): string {
  validateMarkdownFileMeta({ fileName, sizeBytes: buffer.byteLength }, options);
  if (!isValidUtf8(buffer)) {
    throw new MarkdownValidationError("invalid_utf8", "Content must be valid UTF-8");
  }
  const text = buffer.toString("utf8");
  if (hasBinaryOrNullContent(text)) {
    throw new MarkdownValidationError(
      "invalid_text",
      "Content contains disallowed control characters or null bytes"
    );
  }
  return text;
}
