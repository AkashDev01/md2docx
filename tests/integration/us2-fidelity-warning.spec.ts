import { describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../../backend/src/api/server.js";
import { createConversion, waitForTerminalStatus } from "../helpers/conversionHttp";

import type { ConversionWarningsResponse } from "../../shared/types/conversion";

/** Invalid Mermaid body is expected to yield at least one pipeline warning when the worker runs. */
const markdownWithBrokenMermaid = `# Fidelity sample

\`\`\`mermaid
not_valid_mermaid_syntax @@@
\`\`\`
`;

describe("US2 integration: fidelity warnings surface for partial diagram handling", { timeout: 120_000 }, () => {
  it("exposes non-zero warningCount on status when Mermaid cannot be rendered faithfully", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(
      app,
      markdownWithBrokenMermaid,
      "mermaid-warn.md",
      { generatePreview: "true" }
    );
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");
    expect(typeof st.warningCount).toBe("number");
    expect(st.warningCount).toBeGreaterThan(0);
  });

  it("lists at least one mermaid-category warning from GET /warnings", async () => {
    const app = createApp();
    const { conversionId, sessionId } = await createConversion(
      app,
      markdownWithBrokenMermaid,
      "mermaid-warn.md",
      { generatePreview: "true" }
    );
    const st = await waitForTerminalStatus(app, conversionId, sessionId);
    expect(st.status).toBe("completed");

    const res = await request(app)
      .get(`/api/v1/conversions/${conversionId}/warnings`)
      .set("X-Session-Id", sessionId);

    expect(res.status).toBe(200);
    const body = res.body as ConversionWarningsResponse;
    expect(body.warnings.length).toBeGreaterThan(0);
    expect(body.warnings.some((w) => w.category === "mermaid")).toBe(true);
  });
});
