import request from "supertest";
import type { Express } from "express";

import type {
  ConversionAccepted,
  ConversionStatus,
  ConversionStatusResponse,
  ConversionWarningsResponse,
  PreviewResponse,
} from "../../shared/types/conversion";

const terminalStates: ConversionStatus[] = ["completed", "failed", "cancelled"];

export interface SimpleConversion {
  app: Express;
  conversionId: string;
  sessionId: string;
}

export async function waitForTerminalStatus(
  app: Express,
  conversionId: string,
  sessionId: string,
  timeoutMs = 25_000
): Promise<ConversionStatusResponse> {
  const deadline = Date.now() + timeoutMs;
  let latest: ConversionStatusResponse | null = null;
  while (Date.now() < deadline) {
    const res = await request(app)
      .get(`/api/v1/conversions/${conversionId}`)
      .set("X-Session-Id", sessionId);
    if (res.status !== 200) {
      throw new Error(`Expected 200 from status, got ${res.status}`);
    }
    latest = res.body as ConversionStatusResponse;
    if (terminalStates.includes(latest.status)) {
      return latest;
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Timed out waiting for terminal status. Last=${latest?.status ?? "none"}`);
}

export async function createConversion(
  app: Express,
  markdown: string,
  fileName: string,
  fields?: Record<string, string>
): Promise<SimpleConversion> {
  let req = request(app).post("/api/v1/conversions");
  for (const [k, v] of Object.entries(fields ?? {})) {
    req = req.field(k, v);
  }
  const res = await req.attach("file", Buffer.from(markdown, "utf8"), { filename: fileName });
  if (res.status !== 202) {
    throw new Error(`Expected 202 from create conversion, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
  const body = res.body as ConversionAccepted;
  return {
    app,
    conversionId: body.conversionId,
    sessionId: String(res.headers["x-session-id"]),
  };
}

/**
 * After one completed conversion, probes GET preview and GET warnings without a second pipeline run.
 */
export async function probePreviewAndWarnings(
  app: Express
): Promise<{ preview: boolean; warnings: boolean }> {
  const none = { preview: false, warnings: false };
  try {
    const { conversionId, sessionId } = await createConversion(app, "# probe-pw\n", "probe.md", {
      generatePreview: "true",
    });
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    if (st.status !== "completed") {
      return none;
    }
    const pr = await request(app)
      .get(`/api/v1/conversions/${conversionId}/preview`)
      .set("X-Session-Id", sessionId);
    let preview = false;
    if (pr.status === 200) {
      const body = pr.body as PreviewResponse;
      preview =
        body.conversionId === conversionId &&
        typeof body.generatedAt === "string" &&
        Array.isArray(body.sections) &&
        body.sections.length > 0;
    }
    const wr = await request(app)
      .get(`/api/v1/conversions/${conversionId}/warnings`)
      .set("X-Session-Id", sessionId);
    let warnings = false;
    if (wr.status === 200) {
      const wb = wr.body as ConversionWarningsResponse;
      warnings = wb.conversionId === conversionId && Array.isArray(wb.warnings);
    }
    return { preview, warnings };
  } catch {
    return none;
  }
}

/** True when DELETE /conversions/{id} returns 202 while the job is still cancellable. */
export async function probeCancelEndpoint(app: Express): Promise<boolean> {
  try {
    const { conversionId, sessionId } = await createConversion(app, "# probe-cancel\n", "probe.md");
    const del = await request(app)
      .delete(`/api/v1/conversions/${conversionId}`)
      .set("X-Session-Id", sessionId);
    return del.status === 202;
  } catch {
    return false;
  }
}

/**
 * True when POST /conversions/{id}/retry returns 409 for a completed conversion
 * (confirms the retry route is mounted and enforces retryability rules).
 */
export async function probeRetryRouteMounted(app: Express): Promise<boolean> {
  try {
    const { conversionId, sessionId } = await createConversion(app, "# probe-retry\n", "probe.md");
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    if (st.status !== "completed") {
      return false;
    }
    const res = await request(app)
      .post(`/api/v1/conversions/${conversionId}/retry`)
      .set("X-Session-Id", sessionId);
    return res.status === 409;
  } catch {
    return false;
  }
}

/** Marker documented for US3 tests; backend should fail the pipeline once when this appears in source markdown. */
export const MD2DOCX_TEST_FORCE_CONVERSION_FAILURE = "<!-- MD2DOCX_TEST_FORCE_CONVERSION_FAILURE -->";

/** True when the failure marker yields `failed` and POST retry returns 202 (US3 wiring present). */
export async function probeForcedFailureRetryAccepted(app: Express): Promise<boolean> {
  try {
    const md = `# t\n\n${MD2DOCX_TEST_FORCE_CONVERSION_FAILURE}\n`;
    const { conversionId, sessionId } = await createConversion(app, md, "force.md");
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    if (st.status !== "failed") {
      return false;
    }
    const r = await request(app)
      .post(`/api/v1/conversions/${conversionId}/retry`)
      .set("X-Session-Id", sessionId);
    return r.status === 202;
  } catch {
    return false;
  }
}
