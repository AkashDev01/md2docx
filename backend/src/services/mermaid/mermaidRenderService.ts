import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";

import type { DiagramTheme } from "../../../../shared/types/conversion.js";
import type { FidelityWarning } from "../../../../shared/types/fidelityWarning.js";

import type { SessionStore } from "../../lib/storage/sessionStore.js";
import { resolveMmdcCommand } from "../../lib/tooling/checkBinaries.js";

function themeArgs(theme: DiagramTheme): string[] {
  if (theme === "default") return [];
  return ["-t", theme];
}

function runMmdc(
  inputPath: string,
  outputPath: string,
  theme: DiagramTheme,
  timeoutMs: number
): Promise<{ ok: boolean; stderr: string }> {
  return new Promise((resolve) => {
    const args = ["-i", inputPath, "-o", outputPath, ...themeArgs(theme)];
    const command = resolveMmdcCommand();
    const child = spawn(command, args, {
      cwd: path.dirname(inputPath),
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32" && /\.(cmd|bat)$/i.test(command),
      env: process.env,
    });
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      resolve({ ok: false, stderr: "mmdc timed out" });
    }, timeoutMs);
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (c: string) => {
      stderr += c;
    });
    child.on("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, stderr: stderr || "mmdc spawn failed" });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, stderr: stderr.trim() });
    });
  });
}

export interface MermaidRenderContext {
  sessionStore: SessionStore;
  sessionId: string;
  conversionId: string;
  diagramTheme: DiagramTheme;
  mmdcAvailable: boolean;
}

export interface MermaidRenderOutcome {
  markdown: string;
  warnings: FidelityWarning[];
}

/**
 * Renders ```mermaid``` fences to SVG assets when `mmdc` is available; otherwise leaves
 * fenced content in place and records fidelity warnings.
 */
export async function renderMermaidBlocks(
  markdown: string,
  ctx: MermaidRenderContext
): Promise<MermaidRenderOutcome> {
  const warnings: FidelityWarning[] = [];
  const blockRe = /```mermaid\s*\r?\n([\s\S]*?)```/gi;
  const matches = [...markdown.matchAll(blockRe)];
  if (matches.length === 0) {
    return { markdown, warnings };
  }

  if (!ctx.mmdcAvailable) {
    for (let i = 0; i < matches.length; i++) {
      warnings.push({
        warningId: randomUUID(),
        severity: "warning",
        category: "mermaid",
        message:
          "Mermaid CLI (mmdc) is not available; diagrams were left as markdown code fences.",
        sourceLocation: `mermaid:block:${i}`,
        fallbackApplied: true,
      });
    }
    return { markdown, warnings };
  }

  const base = `conversions/${ctx.conversionId}/assets`;
  let cursor = 0;
  let diagramIndex = 0;
  let out = "";

  for (const match of matches) {
    const idx = match.index ?? 0;
    const full = match[0];
    const inner = (match[1] ?? "").trimEnd();
    out += markdown.slice(cursor, idx);

    const relMmd = `${base}/diagram-${diagramIndex}.mmd`;
    // DOCX export is more reliable with PNG than SVG in many local Pandoc setups.
    const relPng = `${base}/diagram-${diagramIndex}.png`;
    await ctx.sessionStore.writeFile(ctx.sessionId, relMmd, `${inner}\n`);
    const absMmd = ctx.sessionStore.filePath(ctx.sessionId, relMmd);
    const absPng = ctx.sessionStore.filePath(ctx.sessionId, relPng);
    const { ok, stderr } = await runMmdc(absMmd, absPng, ctx.diagramTheme, 60_000);
    if (!ok) {
      warnings.push({
        warningId: randomUUID(),
        severity: "warning",
        category: "mermaid",
        message: `Mermaid render failed for block ${diagramIndex}: ${stderr || "unknown error"}`,
        sourceLocation: `mermaid:block:${diagramIndex}`,
        fallbackApplied: true,
      });
      out += full;
    } else {
      const imageMd = `![mermaid diagram ${diagramIndex}](${path.posix.join(
        "assets",
        `diagram-${diagramIndex}.png`
      )})`;
      out += imageMd;
    }
    cursor = idx + full.length;
    diagramIndex += 1;
  }

  out += markdown.slice(cursor);
  return { markdown: out, warnings };
}
