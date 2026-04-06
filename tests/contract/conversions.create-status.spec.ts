import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";

import type {
  ConversionAccepted,
  ConversionStatus,
  ConversionStatusResponse,
} from "../../shared/types/conversion";

const terminalStates: ConversionStatus[] = ["completed", "failed", "cancelled"];

async function waitForTerminalStatus(
  app: ReturnType<typeof createApp>,
  conversionId: string,
  sessionId: string,
  timeoutMs = 15_000
): Promise<ConversionStatusResponse> {
  const deadline = Date.now() + timeoutMs;
  let latest: ConversionStatusResponse | null = null;
  while (Date.now() < deadline) {
    const res = await request(app)
      .get(`/api/v1/conversions/${conversionId}`)
      .set("X-Session-Id", sessionId);
    expect(res.status).toBe(200);
    latest = res.body as ConversionStatusResponse;
    if (terminalStates.includes(latest.status)) {
      return latest;
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Timed out waiting for terminal status. Last=${latest?.status ?? "none"}`);
}

describe("POST /api/v1/conversions and GET /api/v1/conversions/{conversionId}", () => {
  it("returns 202 with conversionId, status, links, and session header on multipart upload", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/conversions")
      .field("strictFidelity", "true")
      .attach("file", Buffer.from("# hello\n", "utf8"), { filename: "doc.md" });

    expect(res.status).toBe(202);
    expect(typeof res.headers["x-session-id"]).toBe("string");
    const body = res.body as ConversionAccepted;
    expect(body).toMatchObject({
      conversionId: expect.any(String),
      status: "queued",
      links: {
        self: expect.stringMatching(/\/api\/v1\/conversions\/.+/),
        preview: expect.stringMatching(/\/preview$/),
        warnings: expect.stringMatching(/\/warnings$/),
        download: expect.stringMatching(/\/download$/),
      },
    });
    expect(body.links.self).toContain(body.conversionId);
  });

  it("returns 400 when file part is missing", async () => {
    const app = createApp();
    const res = await request(app).post("/api/v1/conversions").field("strictFidelity", "false");

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it("returns 200 status and reaches terminal state for created conversion", async () => {
    const app = createApp();
    const created = await request(app)
      .post("/api/v1/conversions")
      .attach("file", Buffer.from("# x\n", "utf8"), { filename: "x.md" });

    expect(created.status).toBe(202);
    const { conversionId } = created.body as ConversionAccepted;
    const sessionId = String(created.headers["x-session-id"]);

    const status = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(status.conversionId).toBe(conversionId);
    expect(status.requestedAt).toBeTruthy();
    if (status.status === "completed") {
      expect(status.outputReady).toBe(true);
      expect(status.completedAt).toBeTruthy();
    }
  });

  it("returns 404 for unknown conversionId", async () => {
    const app = createApp();
    const res = await request(app)
      .get("/api/v1/conversions/00000000-0000-4000-8000-000000000000")
      .set("X-Session-Id", "test-session");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });
});
