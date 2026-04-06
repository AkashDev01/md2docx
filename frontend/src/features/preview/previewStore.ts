import type { ConversionWarningsResponse, PreviewResponse } from '../../../../shared/types/conversion';
import type { FidelityWarning } from '../../../../shared/types/fidelityWarning';
import { ConversionApiClient } from '../../lib/api-client/conversionApi';
import {
  recordPreviewFetchDuration,
  recordWarningsFetchDuration,
} from '../../lib/pretext/previewMetrics';

export type PreviewStorePhase = 'idle' | 'loading' | 'ready' | 'error';

export type PreviewStoreSnapshot = {
  conversionId: string | null;
  preview: PreviewResponse | null;
  warnings: FidelityWarning[];
  phase: PreviewStorePhase;
  previewError: unknown | null;
  warningsError: unknown | null;
  lastPreviewAt: number | null;
  lastWarningsAt: number | null;
  updatedAt: number;
};

export type PreviewStore = {
  getSnapshot: () => PreviewStoreSnapshot;
  subscribe: (listener: () => void) => () => void;
  setConversionId: (conversionId: string | null) => void;
  refreshAll: () => Promise<void>;
  dispose: () => void;
};

function emptySnapshot(conversionId: string | null): PreviewStoreSnapshot {
  return {
    conversionId,
    preview: null,
    warnings: [],
    phase: conversionId ? 'loading' : 'idle',
    previewError: null,
    warningsError: null,
    lastPreviewAt: null,
    lastWarningsAt: null,
    updatedAt: Date.now(),
  };
}

/**
 * Fetches `GET /preview` and `GET /warnings` for the active conversion.
 * Callers should trigger `refreshAll` when conversion status changes.
 */
export function createPreviewStore(client: ConversionApiClient): PreviewStore {
  const listeners = new Set<() => void>();
  let snapshot = emptySnapshot(null);
  let disposed = false;
  let inFlight = false;

  const emit = (): void => {
    snapshot = { ...snapshot, updatedAt: Date.now() };
    for (const listener of listeners) {
      listener();
    }
  };

  const getSnapshot = (): PreviewStoreSnapshot => snapshot;

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const setConversionId = (conversionId: string | null): void => {
    if (snapshot.conversionId === conversionId) {
      return;
    }
    snapshot = emptySnapshot(conversionId);
    emit();
  };

  const refreshAll = async (): Promise<void> => {
    const id = snapshot.conversionId;
    if (!id || disposed || inFlight) {
      return;
    }
    inFlight = true;
    snapshot = {
      ...snapshot,
      phase: 'loading',
      previewError: null,
      warningsError: null,
    };
    emit();

    const previewPromise = (async (): Promise<
      { ok: true; body: PreviewResponse } | { ok: false; error: unknown }
    > => {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      try {
        const body = await client.getPreview(id);
        if (typeof performance !== 'undefined') {
          recordPreviewFetchDuration(performance.now() - t0);
        }
        return { ok: true, body };
      } catch (error: unknown) {
        if (typeof performance !== 'undefined') {
          recordPreviewFetchDuration(performance.now() - t0);
        }
        return { ok: false, error };
      }
    })();

    const warningsPromise = (async (): Promise<
      { ok: true; body: ConversionWarningsResponse } | { ok: false; error: unknown }
    > => {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      try {
        const body = await client.listWarnings(id);
        if (typeof performance !== 'undefined') {
          recordWarningsFetchDuration(performance.now() - t0);
        }
        return { ok: true, body };
      } catch (error: unknown) {
        if (typeof performance !== 'undefined') {
          recordWarningsFetchDuration(performance.now() - t0);
        }
        return { ok: false, error };
      }
    })();

    const [previewResult, warningsResult] = await Promise.all([previewPromise, warningsPromise]);

    if (disposed) {
      inFlight = false;
      return;
    }

    const nextPreview = previewResult.ok ? previewResult.body : null;
    const nextWarnings = warningsResult.ok ? warningsResult.body.warnings : [];

    snapshot = {
      ...snapshot,
      preview: nextPreview,
      warnings: nextWarnings,
      previewError: previewResult.ok ? null : previewResult.error,
      warningsError: warningsResult.ok ? null : warningsResult.error,
      lastPreviewAt: previewResult.ok ? Date.now() : snapshot.lastPreviewAt,
      lastWarningsAt: warningsResult.ok ? Date.now() : snapshot.lastWarningsAt,
      phase: previewResult.ok || warningsResult.ok ? 'ready' : 'error',
    };
    emit();
    inFlight = false;
  };

  const dispose = (): void => {
    disposed = true;
    listeners.clear();
  };

  return { getSnapshot, subscribe, setConversionId, refreshAll, dispose };
}
