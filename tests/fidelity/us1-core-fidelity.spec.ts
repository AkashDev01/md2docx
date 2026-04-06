import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

type FidelityBaseline = {
  fixture: string;
  expect: {
    headingLevelsPresent: number[];
    containsTable: boolean;
    containsMermaidFence: boolean;
    containsIndentedBlock: boolean;
    containsBoldItalic: boolean;
  };
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, "fixtures", "us1-core-fidelity.md");
const baselinePath = path.join(__dirname, "baselines", "us1-core-fidelity.json");

describe("US1 fidelity baseline fixture", () => {
  it("contains all expected markdown constructs from baseline", () => {
    const fixture = readFileSync(fixturePath, "utf8");
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8")) as FidelityBaseline;

    expect(fixture.length).toBeGreaterThan(0);
    for (const level of baseline.expect.headingLevelsPresent) {
      const headingPattern = new RegExp(`^${"#".repeat(level)}\\s+.+$`, "m");
      expect(fixture).toMatch(headingPattern);
    }
    if (baseline.expect.containsTable) {
      expect(fixture).toMatch(/^\|.+\|$/m);
    }
    if (baseline.expect.containsMermaidFence) {
      expect(fixture).toContain("```mermaid");
    }
    if (baseline.expect.containsIndentedBlock) {
      expect(fixture).toMatch(/^ {4}\S.+$/m);
    }
    if (baseline.expect.containsBoldItalic) {
      expect(fixture).toMatch(/\*\*.+\*\*/);
      expect(fixture).toMatch(/\*.+\*/);
    }
  });
});
