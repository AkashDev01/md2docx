import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";

import type { ConversionAccepted, ConversionStatusResponse } from "../../shared/types/conversion";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, "../fidelity/fixtures/us1-core-fidelity.md");

describe("US1 integration: markdown upload to DOCX download (contract paths)", { timeout: 120_000 }, () => {
  it("accepts representative markdown, reaches completed status, and serves download bytes", async () => {
    const markdown = readFileSync(fixturePath, "utf8");
    const app = createApp();

    const created = await request(app)
      .post("/api/v1/conversions")
      .field("generatePreview", "true")
      .attach("file", Buffer.from(markdown, "utf8"), { filename: "us1-core-fidelity.md" });

    expect(created.status).toBe(202);
    const { conversionId } = created.body as ConversionAccepted;
    const sessionId = String(created.headers["x-session-id"]);

    let st: ConversionStatusResponse | null = null;
    for (let i = 0; i < 120; i++) {
      const statusRes = await request(app)
        .get(`/api/v1/conversions/${conversionId}`)
        .set("X-Session-Id", sessionId);
      expect(statusRes.status).toBe(200);
      st = statusRes.body as ConversionStatusResponse;
      if (st.status === "completed" || st.status === "failed" || st.status === "cancelled") {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    expect(st).toBeTruthy();
    expect(st?.status).toBe("completed");
    expect(st?.outputReady).toBe(true);

    const dl = await request(app)
      .get(`/api/v1/conversions/${conversionId}/download`)
      .set("X-Session-Id", sessionId);
    expect(dl.status).toBe(200);
    expect(dl.headers["content-type"]).toMatch(
      /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/
    );
    const len = Buffer.isBuffer(dl.body) ? dl.body.length : String(dl.body).length;
    expect(len).toBeGreaterThan(0);
  });
});
