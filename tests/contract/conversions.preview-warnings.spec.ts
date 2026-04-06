import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import { createConversion, waitForTerminalStatus } from "../helpers/conversionHttp";

import type {
  ConversionWarningsResponse,
  PreviewResponse,
} from "../../shared/types/conversion";
import type { FidelityWarning } from "../../shared/types/fidelityWarning";

describe("GET /api/v1/conversions/{conversionId}/preview and /warnings", { timeout: 120_000 }, () => {
  it("returns 404 ErrorResponse for GET preview on unknown conversionId", async () => {
    const app = createApp();
    const res = await request(app)
      .get("/api/v1/conversions/00000000-0000-4000-8000-000000000000/preview")
      .set("X-Session-Id", "test-session");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 404 ErrorResponse for GET warnings on unknown conversionId", async () => {
    const app = createApp();
    const res = await request(app)
      .get("/api/v1/conversions/00000000-0000-4000-8000-000000000000/warnings")
      .set("X-Session-Id", "test-session");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 200 PreviewResponse and warnings payload for completed conversion", async () => {
    const app = createApp();
    const markdown = `# Preview contract

\`\`\`mermaid
not_valid_mermaid_syntax @@@
\`\`\`
`;
    const { conversionId, sessionId } = await createConversion(app, markdown, "preview.md", {
      generatePreview: "true",
    });
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");

    const previewRes = await request(app)
      .get(`/api/v1/conversions/${conversionId}/preview`)
      .set("X-Session-Id", sessionId);
    expect(previewRes.status).toBe(200);
    const previewBody = previewRes.body as PreviewResponse;
    expect(previewBody.conversionId).toBe(conversionId);
    expect(typeof previewBody.generatedAt).toBe("string");
    expect(Array.isArray(previewBody.sections)).toBe(true);
    expect(previewBody.sections.length).toBeGreaterThan(0);
    for (const section of previewBody.sections) {
      expect(section).toMatchObject({
        id: expect.any(String),
        type: expect.stringMatching(/^(heading|paragraph|list|table|diagram|code|quote|other)$/),
        text: expect.any(String),
      });
    }

    const warningsRes = await request(app)
      .get(`/api/v1/conversions/${conversionId}/warnings`)
      .set("X-Session-Id", sessionId);
    expect(warningsRes.status).toBe(200);
    const warningsBody = warningsRes.body as ConversionWarningsResponse;
    expect(warningsBody.conversionId).toBe(conversionId);
    expect(Array.isArray(warningsBody.warnings)).toBe(true);
    expect(warningsBody.warnings.length).toBeGreaterThan(0);
    for (const w of warningsBody.warnings) {
      const fw = w as FidelityWarning;
      expect(fw.warningId).toEqual(expect.any(String));
      expect(["info", "warning", "high"]).toContain(fw.severity);
      expect(["mermaid", "table", "style", "indentation", "unicode", "asset", "unknown"]).toContain(
        fw.category
      );
      expect(typeof fw.message).toBe("string");
      expect(typeof fw.sourceLocation).toBe("string");
    }
  });

  it("returns 409 when preview was disabled at conversion creation", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(app, "# no preview\n", "no-preview.md", {
      generatePreview: "false",
    });
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");

    const res = await request(app)
      .get(`/api/v1/conversions/${conversionId}/preview`)
      .set("X-Session-Id", sessionId);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });
});
