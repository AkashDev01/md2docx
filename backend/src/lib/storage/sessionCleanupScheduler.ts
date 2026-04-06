import type { SessionStore } from "./sessionStore.js";
import { stat } from "node:fs/promises";

export interface SessionCleanupSchedulerOptions {
  sessionStore: SessionStore;
  /** Sessions whose directory mtime is older than this are removed. */
  ttlMs: number;
  intervalMs: number;
}

function parseEnvInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return defaultValue;
  }
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : defaultValue;
}

/**
 * Periodically deletes session directories under the store root when their mtime exceeds `ttlMs`.
 * Returns a disposer to clear the interval.
 */
export function startSessionCleanupScheduler(options: SessionCleanupSchedulerOptions): () => void {
  const { sessionStore, ttlMs, intervalMs } = options;
  if (ttlMs <= 0 || intervalMs <= 0) {
    return () => undefined;
  }

  const runPass = async (): Promise<void> => {
    const ids = await sessionStore.listSessionIds();
    const now = Date.now();
    for (const id of ids) {
      try {
        const dir = sessionStore.sessionPath(id);
        const st = await stat(dir);
        if (!st.isDirectory()) {
          continue;
        }
        if (now - st.mtimeMs > ttlMs) {
          await sessionStore.deleteSession(id);
        }
      } catch {
        /* ignore per-session failures */
      }
    }
  };

  const handle = setInterval(() => {
    void runPass();
  }, intervalMs);

  void runPass();

  return () => {
    clearInterval(handle);
  };
}

/** Reads TTL/interval from env and starts the scheduler (no-op when TTL is 0). */
export function startSessionCleanupSchedulerFromEnv(sessionStore: SessionStore): () => void {
  const ttlMs = parseEnvInt("MD2DOCX_SESSION_TTL_MS", 86_400_000);
  const intervalMs = parseEnvInt("MD2DOCX_SESSION_CLEANUP_INTERVAL_MS", 3_600_000);
  return startSessionCleanupScheduler({ sessionStore, ttlMs, intervalMs });
}
