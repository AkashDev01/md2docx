import { createHash } from "node:crypto";

import {
  validateMarkdownContent,
  type MarkdownValidationOptions,
} from "../../lib/validation/markdownValidation.js";

export interface MarkdownIngestionResult {
  documentId: string;
  normalizedMarkdown: string;
  contentHash: string;
}

function stripBom(text: string): string {
  if (text.charCodeAt(0) === 0xfeff) {
    return text.slice(1);
  }
  return text;
}

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function trimTrailingBlankLines(text: string): string {
  return text.replace(/\s+$/, "");
}

/**
 * Validates upload bytes, normalizes line endings / BOM, and hashes canonical UTF-8 content.
 */
export function ingestMarkdownDocument(
  documentId: string,
  buffer: Buffer,
  fileName: string,
  options?: MarkdownValidationOptions
): MarkdownIngestionResult {
  const rawText = validateMarkdownContent(buffer, fileName, options);
  const normalizedMarkdown = trimTrailingBlankLines(
    normalizeLineEndings(stripBom(rawText)).replace(/\n{3,}/g, "\n\n")
  );
  const contentHash = createHash("sha256").update(normalizedMarkdown, "utf8").digest("hex");
  return { documentId, normalizedMarkdown, contentHash };
}
