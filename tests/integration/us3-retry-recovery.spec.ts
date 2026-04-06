import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import {
  createConversion,
  MD2DOCX_TEST_FORCE_CONVERSION_FAILURE,
  waitForTerminalStatus,
} from "../helpers/conversionHttp";

import type { ConversionAccepted } from "../../shared/types/conversion";

describe("US3 integration: retry after controlled failure", { timeout: 120_000 }, () => {
  it("failed conversion accepts retry and eventually produces downloadable DOCX", async () => {
    const app = createApp();
    const md = `# recovery\n\n${MD2DOCX_TEST_FORCE_CONVERSION_FAILURE}\n`;
    const { conversionId, sessionId } = await createConversion(app, md, "recovery.md");

    const failed = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(failed.status).toBe("failed");

    const retryRes = await request(app)
      .post(`/api/v1/conversions/${conversionId}/retry`)
      .set("X-Session-Id", sessionId);

    expect(retryRes.status).toBe(202);
    const accepted = retryRes.body as ConversionAccepted;
    expect(accepted.status).toBe("queued");
    const activeId = accepted.conversionId;

    const final = await waitForTerminalStatus(app, activeId, sessionId);
    expect(final.status).toBe("completed");
    expect(final.outputReady).toBe(true);

    const dl = await request(app)
      .get(`/api/v1/conversions/${activeId}/download`)
      .set("X-Session-Id", sessionId);
    expect(dl.status).toBe(200);
    expect(dl.headers["content-type"]).toMatch(
      /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/
    );
    const len = Buffer.isBuffer(dl.body) ? dl.body.length : String(dl.body).length;
    expect(len).toBeGreaterThan(0);
  });

  it("DELETE and retry paths return structured errors for unknown jobs (session-safe)", async () => {
    const app = createApp();
    const del = await request(app)
      .delete("/api/v1/conversions/00000000-0000-4000-8000-000000000000")
      .set("X-Session-Id", "recovery-test-session");
    expect(del.status).toBe(404);

    const post = await request(app)
      .post("/api/v1/conversions/00000000-0000-4000-8000-000000000000/retry")
      .set("X-Session-Id", "recovery-test-session");
    expect(post.status).toBe(404);
    expect(post.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });
});
