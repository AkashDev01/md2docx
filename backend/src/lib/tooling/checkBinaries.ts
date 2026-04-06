import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

export type BinaryId = "pandoc" | "mmdc";

export interface BinaryProbeResult {
  id: BinaryId;
  command: string;
  args: readonly string[];
  ok: boolean;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  versionLine: string | null;
  stderrSnippet: string | null;
  errorMessage: string | null;
}

export interface BinarySuiteStatus {
  pandoc: BinaryProbeResult;
  mmdc: BinaryProbeResult;
  allOk: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max)}...`;
}

function needsShell(command: string): boolean {
  return process.platform === "win32" && /\.(cmd|bat)$/i.test(command);
}

function firstExistingPath(candidates: string[]): string | null {
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function searchRoots(): string[] {
  return [
    process.cwd(),
    path.resolve(process.cwd(), ".."),
    path.resolve(process.cwd(), "..", ".."),
  ];
}

export function resolvePandocCommand(): string {
  const fromEnv = process.env.MD2DOCX_PANDOC_PATH?.trim();
  if (fromEnv) {
    return fromEnv;
  }

  for (const root of searchRoots()) {
    const toolsRoot = path.resolve(root, "tools", "pandoc");
    try {
      const entries = readdirSync(toolsRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
      for (const folder of entries) {
        const localExe =
          process.platform === "win32"
            ? path.join(toolsRoot, folder, "pandoc.exe")
            : path.join(toolsRoot, folder, "pandoc");
        if (existsSync(localExe)) {
          return localExe;
        }
      }
    } catch {
      // ignore local tools lookup failure
    }
  }

  return "pandoc";
}

export function resolveMmdcCommand(): string {
  const fromEnv = process.env.MD2DOCX_MMDC_PATH?.trim();
  if (fromEnv) {
    return fromEnv;
  }

  const candidates = searchRoots().map((root) =>
    process.platform === "win32"
      ? path.resolve(root, "node_modules", ".bin", "mmdc.cmd")
      : path.resolve(root, "node_modules", ".bin", "mmdc")
  );
  const local = firstExistingPath(candidates);
  if (local) {
    return local;
  }

  return "mmdc";
}

function probeBinary(
  id: BinaryId,
  command: string,
  args: readonly string[],
  timeoutMs: number
): Promise<BinaryProbeResult> {
  return new Promise((resolve) => {
    let settled = false;
    const child = spawn(command, [...args], {
      stdio: ["ignore", "pipe", "pipe"],
      shell: needsShell(command),
      env: process.env,
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      resolve({
        id,
        command,
        args,
        ok: false,
        exitCode: child.exitCode,
        signal: "SIGTERM",
        versionLine: null,
        stderrSnippet: truncate(stderr.trim() || "(no stderr)", 500),
        errorMessage: `Timed out after ${timeoutMs}ms`,
      });
    }, timeoutMs);

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        id,
        command,
        args,
        ok: false,
        exitCode: null,
        signal: null,
        versionLine: null,
        stderrSnippet: null,
        errorMessage: err.code === "ENOENT" ? `${command} not found on PATH` : err.message,
      });
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const firstLine = stdout.split(/\r?\n/).find((l) => l.trim().length > 0) ?? null;
      const ok = code === 0 && firstLine !== null;
      resolve({
        id,
        command,
        args,
        ok,
        exitCode: code,
        signal,
        versionLine: ok ? firstLine.trim() : null,
        stderrSnippet: stderr.trim() ? truncate(stderr.trim(), 500) : null,
        errorMessage: ok ? null : `Process exited with code ${code}${signal ? ` signal ${signal}` : ""}`,
      });
    });
  });
}

/**
 * Verifies Pandoc and Mermaid CLI (`mmdc`) are reachable on PATH via short-lived version probes.
 */
export async function checkBinaries(
  options?: { timeoutMs?: number }
): Promise<BinarySuiteStatus> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pandocCommand = resolvePandocCommand();
  const mmdcCommand = resolveMmdcCommand();
  const [pandoc, mmdc] = await Promise.all([
    probeBinary("pandoc", pandocCommand, ["--version"], timeoutMs),
    probeBinary("mmdc", mmdcCommand, ["--version"], timeoutMs),
  ]);
  return {
    pandoc,
    mmdc,
    allOk: pandoc.ok && mmdc.ok,
  };
}
