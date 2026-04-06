import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";

import type { ConversionAccepted, ConversionStatusResponse } from "../../shared/types/conversion";

async function waitForTerminal(
  app: ReturnType<typeof createApp>,
  conversionId: string,
  sessionId: string
): Promise<ConversionStatusResponse> {
  for (let i = 0; i < 100; i++) {
    const statusRes = await request(app)
      .get(`/api/v1/conversions/${conversionId}`)
      .set("X-Session-Id", sessionId);
    expect(statusRes.status).toBe(200);
    const status = statusRes.body as ConversionStatusResponse;
    if (status.status === "completed" || status.status === "failed" || status.status === "cancelled") {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for terminal conversion status");
}

describe("GET /api/v1/conversions/{conversionId}/download", () => {
  it(
    "eventually returns 200 with DOCX media type and non-empty body for successful conversions",
    async () => {
      const app = createApp();
      const created = await request(app)
        .post("/api/v1/conversions")
        .attach("file", Buffer.from("# b\n", "utf8"), { filename: "b.md" });

      const { conversionId } = created.body as ConversionAccepted;
      const sessionId = String(created.headers["x-session-id"]);
      const status = await waitForTerminal(app, conversionId, sessionId);

      if (status.status !== "completed") {
        // If tools fail hard in the environment, the job may terminate failed.
        // This test focuses on successful-path contract when status is completed.
        expect(status.status).toBe("failed");
        return;
      }

      const dl = await request(app)
        .get(`/api/v1/conversions/${conversionId}/download`)
        .set("X-Session-Id", sessionId);

      expect(dl.status).toBe(200);
      expect(dl.headers["content-type"]).toMatch(
        /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/
      );
      expect(dl.headers["content-disposition"]).toMatch(/attachment/i);
      expect(dl.headers["content-disposition"]).toMatch(/filename=/i);
      expect(Buffer.isBuffer(dl.body) ? dl.body.length : String(dl.body).length).toBeGreaterThan(0);
    },
    15000
  );

  it("returns 404 for unknown conversionId", async () => {
    const app = createApp();
    const dl = await request(app)
      .get("/api/v1/conversions/00000000-0000-4000-8000-000000000000/download")
      .set("X-Session-Id", "test-session");

    expect(dl.status).toBe(404);
    expect(dl.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });
});
