import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import {
  createConversion,
  MD2DOCX_TEST_FORCE_CONVERSION_FAILURE,
  waitForTerminalStatus,
} from "../helpers/conversionHttp";

import type { ConversionAccepted, ConversionStatusResponse } from "../../shared/types/conversion";

describe("POST /api/v1/conversions/{conversionId}/retry and DELETE /api/v1/conversions/{conversionId}", {
  timeout: 120_000,
}, () => {
  it("returns 404 ErrorResponse for DELETE on unknown conversionId", async () => {
    const app = createApp();
    const res = await request(app)
      .delete("/api/v1/conversions/00000000-0000-4000-8000-000000000000")
      .set("X-Session-Id", "test-session");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 404 ErrorResponse for POST retry on unknown conversionId", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/conversions/00000000-0000-4000-8000-000000000000/retry")
      .set("X-Session-Id", "test-session");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 202 with ConversionStatusResponse when cancelling a conversion", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(app, "# cancel\n", "cancel.md");
    const del = await request(app)
      .delete(`/api/v1/conversions/${conversionId}`)
      .set("X-Session-Id", sessionId);

    expect(del.status).toBe(202);
    const body = del.body as ConversionStatusResponse;
    expect(body.conversionId).toBe(conversionId);
    expect(["queued", "preprocessing", "converting", "cancelled", "completed", "failed"]).toContain(
      body.status
    );
  });

  it("returns 409 when retrying a conversion that already completed", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(app, "# done\n", "done.md");
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");

    const res = await request(app)
      .post(`/api/v1/conversions/${conversionId}/retry`)
      .set("X-Session-Id", sessionId);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 202 ConversionAccepted when retrying a failed conversion (marker-driven failure)", async () => {
    const app = createApp();
    const md = `# fail\n\n${MD2DOCX_TEST_FORCE_CONVERSION_FAILURE}\n`;
    const { conversionId, sessionId } = await createConversion(app, md, "fail.md");
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("failed");

    const res = await request(app)
      .post(`/api/v1/conversions/${conversionId}/retry`)
      .set("X-Session-Id", sessionId);

    expect(res.status).toBe(202);
    const body = res.body as ConversionAccepted;
    expect(body.conversionId).toBe(conversionId);
    expect(body.status).toBe("queued");
    expect(body.links.self).toContain(body.conversionId);
  });
});
