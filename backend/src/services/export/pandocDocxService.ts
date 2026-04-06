import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import JSZip from "jszip";
import markdownDocx, { Packer } from "markdown-docx";

import type { FidelityWarning } from "../../../../shared/types/fidelityWarning.js";

import type { SessionStore } from "../../lib/storage/sessionStore.js";
import { resolvePandocCommand } from "../../lib/tooling/checkBinaries.js";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function paragraphsFromPlainText(text: string): string {
  const chunks = text.split(/\n{2,}/).map((p) => p.trim());
  const body = (chunks.length ? chunks : [text.trim() || " "])
    .map(
      (chunk) =>
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(chunk.replace(/\n/g, " "))}</w:t></w:r></w:p>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>
</w:document>`;
}

async function buildFallbackDocxBuffer(plainText: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.folder("_rels")?.file(
    ".rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.folder("word")?.file("document.xml", paragraphsFromPlainText(plainText));
  zip.folder("word")?.folder("_rels")?.file(
    "document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`
  );
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return buf;
}

async function buildMarkdownDocxBuffer(markdownText: string): Promise<Buffer> {
  const doc = await markdownDocx(markdownText, { gfm: true });
  return Packer.toBuffer(doc);
}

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
 * Exports markdown to DOCX via Pandoc when available; otherwise emits a minimal OOXML file
 * derived from plain text so jobs can still complete with explicit fidelity warnings.
 */
export async function exportMarkdownToDocx(ctx: PandocExportContext): Promise<PandocExportOutcome> {
  const warnings: FidelityWarning[] = [];
  const outRel = `conversions/${ctx.conversionId}/output/document.docx`;
  const convRel = `conversions/${ctx.conversionId}`;
  const mdAbs = ctx.sessionStore.filePath(ctx.sessionId, ctx.preparedMarkdownRelativePath);
  const workDir = ctx.sessionStore.filePath(ctx.sessionId, convRel);
  const outAbs = ctx.sessionStore.filePath(ctx.sessionId, outRel);
  const mdArg = path.relative(workDir, mdAbs).replace(/\\/g, "/") || "prepared.md";
  const outArg = path.relative(workDir, outAbs).replace(/\\/g, "/") || "output/document.docx";
  let pandocFallbackReason: string | null = null;

  if (ctx.pandocAvailable) {
    await mkdir(path.dirname(outAbs), { recursive: true });
    const args = [
      mdArg,
      "-o",
      outArg,
      "--standalone",
      `--resource-path=${workDir.replace(/\\/g, "/")}`,
    ];
    if (ctx.referenceDocPath && ctx.referenceDocPath.length > 0) {
      args.push("--reference-doc", ctx.referenceDocPath);
    }
    const { ok, stderr } = await runPandoc(args, workDir, 120_000);
    if (ok) {
      return { outputRelativePath: outRel, warnings, usedPandoc: true };
    }
    pandocFallbackReason = `Pandoc failed (${stderr || "unknown error"})`;
  } else {
    pandocFallbackReason = "Pandoc is not available on PATH";
  }

  const mdText = await ctx.sessionStore.readFile(ctx.sessionId, ctx.preparedMarkdownRelativePath);
  const markdown = mdText.toString("utf8");

  try {
    const richFallback = await buildMarkdownDocxBuffer(markdown);
    await ctx.sessionStore.writeFile(ctx.sessionId, outRel, richFallback);
    warnings.push({
      warningId: randomUUID(),
      severity: "warning",
      category: "asset",
      message: `${pandocFallbackReason}; used markdown-docx fallback conversion.`,
      sourceLocation: "export:pandoc",
      fallbackApplied: true,
    });
    return { outputRelativePath: outRel, warnings, usedPandoc: false };
  } catch (fallbackError) {
    const fallbackMessage =
      fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
    warnings.push({
      warningId: randomUUID(),
      severity: "warning",
      category: "asset",
      message: `${pandocFallbackReason}; markdown-docx fallback failed (${fallbackMessage}); generated simplified plain-text DOCX.`,
      sourceLocation: "export:pandoc",
      fallbackApplied: true,
    });
  }
  const plain = markdown
    .replace(/```[\s\S]*?```/g, "\n")
    .replace(/[#>*_]/g, "")
    .replace(/`/g, "")
    .replace(/\[/g, "")
    .replace(/\]/g, "");
  const buf = await buildFallbackDocxBuffer(plain);
  await ctx.sessionStore.writeFile(ctx.sessionId, outRel, buf);
  return { outputRelativePath: outRel, warnings, usedPandoc: false };
}
