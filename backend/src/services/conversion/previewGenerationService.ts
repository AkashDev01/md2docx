import { randomUUID } from "node:crypto";

import type {
  PreviewResponse,
  PreviewSection,
  PreviewSectionType,
} from "../../../../shared/types/conversion.js";

function sectionTypeFromLine(line: string): PreviewSectionType {
  const t = line.trimStart();
  if (t.startsWith("#")) return "heading";
  if (t.startsWith(">")) return "quote";
  if (t.startsWith("```")) return "code";
  if (/^\s*([-*+]|\d+\.)\s/.test(t)) return "list";
  if (t.includes("|") && t.split("|").length > 2) return "table";
  if (t.startsWith("```mermaid")) return "diagram";
  return "paragraph";
}

/**
 * Builds a coarse preview layout from normalized markdown (server-side stand-in for Pretext layout).
 */
export function buildPreviewResponseFromMarkdown(
  conversionId: string,
  markdown: string,
  hasWarnings: boolean
): PreviewResponse {
  const blocks = markdown.split(/\n{2,}/);
  const sections: PreviewSection[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    let type: PreviewSectionType;
    if (trimmed.startsWith("```mermaid")) {
      type = "diagram";
    } else if (trimmed.startsWith("```")) {
      type = "code";
    } else {
      const firstLine = trimmed.split("\n")[0] ?? trimmed;
      type = sectionTypeFromLine(firstLine);
    }
    const text =
      type === "code" || type === "diagram"
        ? trimmed.length > 2000
          ? `${trimmed.slice(0, 2000)}…`
          : trimmed
        : trimmed.replace(/\s+/g, " ").slice(0, 8000);
    sections.push({
      id: randomUUID(),
      type,
      text,
      metrics: { lineCount: trimmed.split("\n").length },
    });
  }

  if (sections.length === 0) {
    sections.push({
      id: randomUUID(),
      type: "paragraph",
      text: "(empty document)",
    });
  }

  return {
    conversionId,
    generatedAt: new Date().toISOString(),
    sections,
    hasWarnings,
  };
}

export function previewPayloadRelativePath(conversionId: string): string {
  return `conversions/${conversionId}/preview/preview.json`;
}
