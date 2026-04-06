import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import { createConversion, waitForTerminalStatus } from "../helpers/conversionHttp";

import type { PreviewResponse } from "../../shared/types/conversion";

describe("US2 integration: preview refresh (stable GET preview)", { timeout: 120_000 }, () => {
  it("two successive preview GETs return contract-safe payloads for the same job", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(
      app,
      "# Refresh\n\nParagraph one.\n\nParagraph two.\n",
      "refresh.md",
      { generatePreview: "true" }
    );
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");

    const first = await request(app)
      .get(`/api/v1/conversions/${conversionId}/preview`)
      .set("X-Session-Id", sessionId);
    const second = await request(app)
      .get(`/api/v1/conversions/${conversionId}/preview`)
      .set("X-Session-Id", sessionId);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const a = first.body as PreviewResponse;
    const b = second.body as PreviewResponse;
    expect(a.conversionId).toBe(conversionId);
    expect(b.conversionId).toBe(conversionId);
    expect(a.sections.length).toBe(b.sections.length);
    expect(a.sections.map((s) => s.type).join("|")).toBe(b.sections.map((s) => s.type).join("|"));
    expect(Date.parse(b.generatedAt)).toBeGreaterThanOrEqual(Date.parse(a.generatedAt));
  });
});
