import { createHash, randomUUID } from "node:crypto";

import type { SessionStore } from "../../lib/storage/sessionStore.js";

export interface OutputDocumentRecord {
  outputId: string;
  conversionId: string;
  /** Path relative to session root */
  relativeFilePath: string;
  fileName: string;
  sizeBytes: number;
  checksumSha256: string;
  downloadToken: string;
  createdAt: string;
}

export function outputMetaRelativePath(conversionId: string): string {
  return `conversions/${conversionId}/output/output-meta.json`;
}

/**
 * Reads generated DOCX bytes from the session store and writes metadata plus a download token.
 */
export async function persistOutputDocument(
  store: SessionStore,
  sessionId: string,
  params: {
    conversionId: string;
    docxRelativePath: string;
    suggestedDownloadName: string;
  }
): Promise<OutputDocumentRecord> {
  const docxBuffer = await store.readFile(sessionId, params.docxRelativePath);
  const checksumSha256 = createHash("sha256").update(docxBuffer).digest("hex");
  const record: OutputDocumentRecord = {
    outputId: randomUUID(),
    conversionId: params.conversionId,
    relativeFilePath: params.docxRelativePath,
    fileName: params.suggestedDownloadName,
    sizeBytes: docxBuffer.byteLength,
    checksumSha256,
    downloadToken: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  await store.writeFile(sessionId, outputMetaRelativePath(params.conversionId), JSON.stringify(record, null, 2));
  return record;
}

export async function readOutputDocumentRecord(
  store: SessionStore,
  sessionId: string,
  conversionId: string
): Promise<OutputDocumentRecord | null> {
  try {
    const raw = await store.readFile(sessionId, outputMetaRelativePath(conversionId));
    return JSON.parse(raw.toString("utf8")) as OutputDocumentRecord;
  } catch {
    return null;
  }
}

/**
 * Authorizes a download: caller must already have matched the session that owns the job.
 * When `token` is provided it must match the persisted download token; when omitted, session ownership suffices.
 */
export function isDownloadAuthorized(
  record: OutputDocumentRecord,
  queryToken: string | undefined
): boolean {
  if (queryToken === undefined || queryToken === "") {
    return true;
  }
  return queryToken === record.downloadToken;
}
