import type { ConversionStatusResponse } from '../../../../shared/types/conversion';
import { ConversionApiClient } from '../../lib/api-client/conversionApi';

export type ConversionStatusPhase =
  | 'idle'
  | 'polling'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'error';

export type ConversionStatusSnapshot = {
  phase: ConversionStatusPhase;
  conversionId: string | null;
  status: ConversionStatusResponse | null;
  error: unknown;
  updatedAt: number;
};

export type UseConversionStatusOptions = {
  pollIntervalMs?: number;
  /** When this returns true, polling stops (default: completed/failed/cancelled). */
  isTerminal?: (response: ConversionStatusResponse) => boolean;
};

export type ConversionStatusStore = {
  getSnapshot: () => ConversionStatusSnapshot;
  subscribe: (onStoreChange: () => void) => () => void;
  refresh: () => Promise<void>;
  downloadDocx: (opts?: { filename?: string }) => Promise<void>;
  dispose: () => void;
};

const defaultIsTerminal = (response: ConversionStatusResponse): boolean =>
  response.status === 'completed' ||
  response.status === 'failed' ||
  response.status === 'cancelled';

function mapPhase(status: ConversionStatusResponse): ConversionStatusPhase {
  switch (status.status) {
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'polling';
  }
}

function isDownloadAllowed(status: ConversionStatusResponse | null): boolean {
  if (!status) return false;
  if (status.status === 'completed') return true;
  return status.outputReady === true && status.status !== 'failed' && status.status !== 'cancelled';
}

/**
 * Starts polling `GET /conversions/:id` until a terminal status (or error).
 * Intended to be held in `useMemo` when wired into React; call `dispose` on unmount.
 */
export function useConversionStatus(
  client: ConversionApiClient,
  conversionId: string | null,
  options: UseConversionStatusOptions = {}
): ConversionStatusStore {
  const pollIntervalMs = options.pollIntervalMs ?? 1500;
  const isTerminal = options.isTerminal ?? defaultIsTerminal;

  let snapshot: ConversionStatusSnapshot = {
    phase: conversionId ? 'polling' : 'idle',
    conversionId,
    status: null,
    error: null,
    updatedAt: Date.now(),
  };

  const listeners = new Set<() => void>();
  let disposed = false;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  let inFlight = false;

  const emit = (): void => {
    snapshot = { ...snapshot, updatedAt: Date.now() };
    for (const listener of listeners) {
      listener();
    }
  };

  const stopPolling = (): void => {
    if (pollTimer !== undefined) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };

  const refresh = async (): Promise<void> => {
    if (!conversionId || disposed) {
      return;
    }
    if (inFlight) {
      return;
    }
    inFlight = true;
    try {
      const status = await client.getConversion(conversionId);
      if (disposed) {
        return;
      }
      const terminal = isTerminal(status);
      snapshot = {
        ...snapshot,
        status,
        phase: terminal ? mapPhase(status) : 'polling',
        error: null,
        updatedAt: Date.now(),
      };
      emit();
      if (terminal) {
        stopPolling();
      }
    } catch (error: unknown) {
      if (disposed) {
        return;
      }
      snapshot = {
        ...snapshot,
        phase: 'error',
        error,
        updatedAt: Date.now(),
      };
      emit();
      stopPolling();
    } finally {
      inFlight = false;
    }
  };

  const startPolling = (): void => {
    stopPolling();
    if (!conversionId || disposed) {
      return;
    }
    void refresh();
    pollTimer = setInterval(() => {
      void refresh();
    }, pollIntervalMs);
  };

  if (conversionId) {
    startPolling();
  }

  const getSnapshot = (): ConversionStatusSnapshot => snapshot;

  const subscribe = (onStoreChange: () => void): (() => void) => {
    listeners.add(onStoreChange);
    return () => {
      listeners.delete(onStoreChange);
    };
  };

  const downloadDocx = async (opts?: { filename?: string }): Promise<void> => {
    if (!conversionId) {
      throw new Error('No active conversion');
    }
    if (!isDownloadAllowed(snapshot.status)) {
      throw new Error('DOCX is not ready to download yet');
    }
    const blob = await client.downloadDocx(conversionId);
    const filename = opts?.filename ?? `conversion-${conversionId}.docx`;
    triggerBrowserDownload(blob, filename);
  };

  const dispose = (): void => {
    if (disposed) {
      return;
    }
    disposed = true;
    stopPolling();
    listeners.clear();
  };

  return { getSnapshot, subscribe, refresh, downloadDocx, dispose };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function waitForConversionTerminal(
  store: Pick<ConversionStatusStore, 'getSnapshot' | 'subscribe'>,
  options?: { signal?: AbortSignal }
): Promise<ConversionStatusSnapshot> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe: () => void = () => {};

    const settle = (fn: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      unsubscribe();
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      fn();
    };

    const onAbort = (): void => {
      settle(() => {
        reject(options?.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
      });
    };

    if (options?.signal?.aborted) {
      settle(() => {
        reject(options.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
      });
      return;
    }
    options?.signal?.addEventListener('abort', onAbort);

    unsubscribe = store.subscribe(() => {
      const next = store.getSnapshot();
      if (next.phase === 'completed' || next.phase === 'failed' || next.phase === 'cancelled') {
        settle(() => {
          resolve(next);
        });
        return;
      }
      if (next.phase === 'error') {
        settle(() => {
          reject(next.error instanceof Error ? next.error : new Error('Conversion status error'));
        });
      }
    });

    const initial = store.getSnapshot();
    if (initial.phase === 'completed' || initial.phase === 'failed' || initial.phase === 'cancelled') {
      settle(() => {
        resolve(initial);
      });
      return;
    }
    if (initial.phase === 'error') {
      settle(() => {
        reject(initial.error instanceof Error ? initial.error : new Error('Conversion status error'));
      });
    }
  });
}
