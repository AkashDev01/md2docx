/** Matches backend `DEFAULT_MAX_MARKDOWN_BYTES` in `markdownValidation.ts`. */
export const CLIENT_MAX_MARKDOWN_BYTES = 5 * 1024 * 1024;

const MARKDOWN_NAME_RE = /\.(md|markdown)$/i;

export type UploadValidationIssue = {
  code: 'empty' | 'too_large' | 'extension';
  message: string;
};

export function validateMarkdownUpload(file: File | Blob): UploadValidationIssue | null {
  if (file.size <= 0) {
    return { code: 'empty', message: 'File is empty.' };
  }
  if (file.size > CLIENT_MAX_MARKDOWN_BYTES) {
    return {
      code: 'too_large',
      message: `File exceeds maximum size of ${CLIENT_MAX_MARKDOWN_BYTES} bytes.`,
    };
  }
  if (typeof File !== 'undefined' && file instanceof File) {
    if (!MARKDOWN_NAME_RE.test(file.name)) {
      return {
        code: 'extension',
        message: 'Expected a .md or .markdown file.',
      };
    }
  }
  return null;
}
