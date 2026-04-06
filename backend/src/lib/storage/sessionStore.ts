import {
  mkdir,
  readdir,
  readFile as readFileFs,
  rm,
  stat,
  writeFile as writeFileFs,
} from "node:fs/promises";
import path from "node:path";

export interface SessionStoreOptions {
  /** Absolute or cwd-relative root directory for all session data. */
  rootDir: string;
}

function assertSafeSegment(segment: string, label: string): void {
  if (!isValidSessionSegment(segment)) {
    throw new Error(`Invalid ${label}: must be a single path segment without ".."`);
  }
}

/** True if the id is safe to use as a single directory name under the session root. */
export function isValidSessionSegment(segment: string): boolean {
  return Boolean(
    segment && !segment.includes("..") && !segment.includes("/") && !segment.includes("\\")
  );
}

/**
 * Resolved absolute path for a session directory.
 */
export function sessionDir(rootDir: string, sessionId: string): string {
  assertSafeSegment(sessionId, "sessionId");
  return path.resolve(rootDir, sessionId);
}

/**
 * Resolved path for a file inside a session (relative path must stay under the session dir).
 */
export function sessionFilePath(rootDir: string, sessionId: string, relativePath: string): string {
  assertSafeSegment(sessionId, "sessionId");
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
  const base = sessionDir(rootDir, sessionId);
  const full = path.resolve(base, normalized);
  const baseWithSep = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
  if (full !== base && !full.startsWith(baseWithSep)) {
    throw new Error("relativePath escapes session directory");
  }
  return full;
}

export class SessionStore {
  readonly rootDir: string;

  constructor(options: SessionStoreOptions) {
    this.rootDir = path.resolve(options.rootDir);
  }

  sessionPath(sessionId: string): string {
    return sessionDir(this.rootDir, sessionId);
  }

  filePath(sessionId: string, relativePath: string): string {
    return sessionFilePath(this.rootDir, sessionId, relativePath);
  }

  async ensureSession(sessionId: string): Promise<string> {
    const dir = this.sessionPath(sessionId);
    await mkdir(dir, { recursive: true });
    return dir;
  }

  async writeFile(sessionId: string, relativePath: string, data: Buffer | string): Promise<void> {
    const target = this.filePath(sessionId, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    const buf = typeof data === "string" ? Buffer.from(data, "utf8") : data;
    await writeFileFs(target, buf);
  }

  async readFile(sessionId: string, relativePath: string): Promise<Buffer> {
    const target = this.filePath(sessionId, relativePath);
    return readFileFs(target);
  }

  async deleteFile(sessionId: string, relativePath: string): Promise<void> {
    const target = this.filePath(sessionId, relativePath);
    await rm(target, { force: true });
  }

  /** Removes the entire session directory. */
  async deleteSession(sessionId: string): Promise<void> {
    const dir = this.sessionPath(sessionId);
    await rm(dir, { recursive: true, force: true });
  }

  async sessionExists(sessionId: string): Promise<boolean> {
    try {
      const st = await stat(this.sessionPath(sessionId));
      return st.isDirectory();
    } catch {
      return false;
    }
  }

  /** Lists immediate child session directory names under the storage root (valid UUID-like segments only). */
  async listSessionIds(): Promise<string[]> {
    try {
      const names = await readdir(this.rootDir);
      return names.filter((n) => isValidSessionSegment(n));
    } catch {
      return [];
    }
  }

  /** Removes a file or directory tree under the session (relative path must stay under the session dir). */
  async removeUnderSession(sessionId: string, relativePath: string): Promise<void> {
    const target = this.filePath(sessionId, relativePath);
    await rm(target, { recursive: true, force: true });
  }
}
