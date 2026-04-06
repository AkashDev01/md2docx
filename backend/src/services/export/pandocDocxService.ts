import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import type { FidelityWarning } from "../../../../shared/types/fidelityWarning.js";

import type { SessionStore } from "../../lib/storage/sessionStore.js";
import { resolvePandocCommand } from "../../lib/tooling/checkBinaries.js";

function runPandoc(
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ ok: boolean; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(resolvePandocCommand(), args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      env: process.env,
    });
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      resolve({ ok: false, stderr: "pandoc timed out" });
    }, timeoutMs);
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (c: string) => {
      stderr += c;
    });
    child.on("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, stderr: stderr || "pandoc spawn failed" });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, stderr: stderr.trim() });
    });
  });
}

export interface PandocExportContext {
  sessionStore: SessionStore;
  sessionId: string;
  conversionId: string;
  /** Markdown path relative to session root */
  preparedMarkdownRelativePath: string;
  pandocAvailable: boolean;
  referenceDocPath?: string | null;
}

export interface PandocExportOutcome {
  outputRelativePath: string;
  warnings: FidelityWarning[];
  usedPandoc: boolean;
}

/**
 * Exports markdown to DOCX using Pandoc only. If Pandoc is unavailable or fails,
 * this function throws and the pipeline marks the conversion as failed.
 */
export async function exportMarkdownToDocx(ctx: PandocExportContext): Promise<PandocExportOutcome> {
  const warnings: FidelityWarning[] = [];
  if (!ctx.pandocAvailable) {
    throw new Error(
      "Pandoc is required for DOCX export but was not found. Install Pandoc or set MD2DOCX_PANDOC_PATH."
    );
  }
  const outRel = `conversions/${ctx.conversionId}/output/document.docx`;
  const convRel = `conversions/${ctx.conversionId}`;
  const mdAbs = ctx.sessionStore.filePath(ctx.sessionId, ctx.preparedMarkdownRelativePath);
  const workDir = ctx.sessionStore.filePath(ctx.sessionId, convRel);
  const outAbs = ctx.sessionStore.filePath(ctx.sessionId, outRel);
  const mdArg = path.relative(workDir, mdAbs).replace(/\\/g, "/") || "prepared.md";
  const outArg = path.relative(workDir, outAbs).replace(/\\/g, "/") || "output/document.docx";

  await mkdir(path.dirname(outAbs), { recursive: true });
  const args = [mdArg, "-o", outArg, "--standalone", `--resource-path=${workDir.replace(/\\/g, "/")}`];
  if (ctx.referenceDocPath && ctx.referenceDocPath.length > 0) {
    args.push("--reference-doc", ctx.referenceDocPath);
  }

  const { ok, stderr } = await runPandoc(args, workDir, 120_000);
  if (!ok) {
    throw new Error(`Pandoc export failed: ${stderr || "unknown error"}`);
  }
  return { outputRelativePath: outRel, warnings, usedPandoc: true };
}
