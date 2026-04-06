import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import { createConversion, waitForTerminalStatus } from "../helpers/conversionHttp";

describe("E2E upload-to-download", { timeout: 120_000 }, () => {
  it("uploads markdown and downloads a DOCX in one session", async () => {
    const app = createApp();
    const markdown = `# E2E Sample

- item one
- item two

| A | B |
| - | - |
| 1 | 2 |
`;
    const { conversionId, sessionId } = await createConversion(app, markdown, "e2e.md", {
      generatePreview: "true",
      strictFidelity: "true",
    });

    const status = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(status.status).toBe("completed");
    expect(status.outputReady).toBe(true);

    const download = await request(app)
      .get(`/api/v1/conversions/${conversionId}/download`)
      .set("X-Session-Id", sessionId);
    expect(download.status).toBe(200);
    expect(download.headers["content-type"]).toMatch(
      /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/
    );
    const len = Buffer.isBuffer(download.body) ? download.body.length : String(download.body).length;
    expect(len).toBeGreaterThan(0);
  });
});
