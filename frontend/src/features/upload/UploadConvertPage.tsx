import type { CreateConversionFormFields } from '../../../../shared/types/conversion';
import { ConversionApiClient } from '../../lib/api-client/conversionApi';
import {
  getPreviewMetricsSnapshot,
  recordConversionCreateDuration,
} from '../../lib/pretext/previewMetrics';
import { createDragonPointerToggle } from '../dragon-pointer/DragonPointerToggle';
import { createFidelityWarningsPanel } from '../fidelity-warnings/FidelityWarningsPanel';
import { createPreviewPane } from '../preview/PreviewPane';
import { createPreviewStore } from '../preview/previewStore';
import { createRecoveryActions } from './RecoveryActions';
import { validateMarkdownUpload } from './uploadValidation';
import {
  triggerBrowserDownload,
  useConversionStatus,
  waitForConversionTerminal,
  type ConversionStatusSnapshot,
  type ConversionStatusStore,
} from './useConversionStatus';

export type UploadConvertPagePhase =
  | 'idle'
  | 'creating'
  | 'tracking'
  | 'ready'
  | 'failed'
  | 'cancelled'
  | 'error';

export type UploadConvertPageSnapshot = {
  phase: UploadConvertPagePhase;
  file: File | Blob | null;
  fileLabel: string | null;
  conversionId: string | null;
  status: ConversionStatusSnapshot | null;
  lastError: unknown | null;
  canSubmit: boolean;
  canDownload: boolean;
};

export type UploadConvertPageOptions = {
  defaultFields?: Partial<Omit<CreateConversionFormFields, 'file'>>;
  pollIntervalMs?: number;
};

export type UploadConvertPageModel = {
  getSnapshot: () => UploadConvertPageSnapshot;
  subscribe: (onStoreChange: () => void) => () => void;
  setFile: (file: File | Blob | null) => void;
  patchFields: (patch: Partial<Omit<CreateConversionFormFields, 'file'>>) => void;
  getFields: () => Omit<CreateConversionFormFields, 'file'>;
  submit: () => Promise<void>;
  /** Delegates to the active conversion store when download is allowed. */
  downloadDocx: (opts?: { filename?: string }) => Promise<void>;
  /** Calls `POST /api/v1/conversions/{id}/retry` and re-attaches polling to the returned job. */
  retryConversion: () => Promise<void>;
  /** Calls `DELETE /api/v1/conversions/{id}` and refreshes status. */
  cancelConversion: () => Promise<void>;
  dispose: () => void;
};

function fileLabel(file: File | Blob | null): string | null {
  if (!file) {
    return null;
  }
  if (typeof File !== 'undefined' && file instanceof File) {
    return file.name;
  }
  return 'markdown.bin';
}

function mergePagePhase(
  creating: boolean,
  statusStore: ConversionStatusStore | null
): UploadConvertPagePhase {
  if (creating) {
    return 'creating';
  }
  if (!statusStore) {
    return 'idle';
  }
  const phase = statusStore.getSnapshot().phase;
  if (phase === 'polling') {
    return 'tracking';
  }
  if (phase === 'completed') {
    return 'ready';
  }
  if (phase === 'failed') {
    return 'failed';
  }
  if (phase === 'cancelled') {
    return 'cancelled';
  }
  if (phase === 'error') {
    return 'error';
  }
  return 'idle';
}

function canDownloadFromStatus(status: ConversionStatusSnapshot | null): boolean {
  if (!status?.status) {
    return false;
  }
  if (status.status.status === 'completed') {
    return true;
  }
  return (
    status.status.outputReady === true &&
    status.status.status !== 'failed' &&
    status.status.status !== 'cancelled'
  );
}

/**
 * Long-lived store: pick file → POST conversion → poll status → download.
 * Wire `subscribe` / `getSnapshot` with `useSyncExternalStore` when React is available.
 */
export function createUploadConvertPageModel(
  client: ConversionApiClient,
  options: UploadConvertPageOptions = {}
): UploadConvertPageModel {
  const listeners = new Set<() => void>();

  let file: File | Blob | null = null;
  let fields: Omit<CreateConversionFormFields, 'file'> = {
    ...options.defaultFields,
  };
  let conversionId: string | null = null;
  let creating = false;
  let lastError: unknown | null = null;

  let statusStore: ConversionStatusStore | null = null;
  let statusUnsubscribe: (() => void) | null = null;

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const detachStatus = (): void => {
    statusUnsubscribe?.();
    statusUnsubscribe = null;
    statusStore?.dispose();
    statusStore = null;
  };

  const attachStatus = (id: string): void => {
    detachStatus();
    conversionId = id;
    statusStore = useConversionStatus(client, id, {
      pollIntervalMs: options.pollIntervalMs,
    });
    statusUnsubscribe = statusStore.subscribe(() => {
      emit();
    });
    emit();
  };

  const getSnapshot = (): UploadConvertPageSnapshot => {
    const status = statusStore ? statusStore.getSnapshot() : null;
    return {
      phase: mergePagePhase(creating, statusStore),
      file,
      fileLabel: fileLabel(file),
      conversionId,
      status,
      lastError,
      canSubmit: Boolean(file) && !creating,
      canDownload: canDownloadFromStatus(status),
    };
  };

  const subscribe = (onStoreChange: () => void): (() => void) => {
    listeners.add(onStoreChange);
    return () => {
      listeners.delete(onStoreChange);
    };
  };

  const setFile = (next: File | Blob | null): void => {
    file = next;
    lastError = null;
    emit();
  };

  const patchFields = (patch: Partial<Omit<CreateConversionFormFields, 'file'>>): void => {
    fields = { ...fields, ...patch };
    emit();
  };

  const getFields = (): Omit<CreateConversionFormFields, 'file'> => ({ ...fields });

  const submit = async (): Promise<void> => {
    if (!file || creating) {
      return;
    }
    const issue = validateMarkdownUpload(file);
    if (issue) {
      lastError = new Error(issue.message);
      emit();
      return;
    }
    creating = true;
    lastError = null;
    emit();
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    try {
      const accepted = await client.createConversion({ ...fields, file });
      if (typeof performance !== 'undefined') {
        recordConversionCreateDuration(performance.now() - t0);
      }
      attachStatus(accepted.conversionId);
    } catch (error: unknown) {
      if (typeof performance !== 'undefined') {
        recordConversionCreateDuration(performance.now() - t0);
      }
      lastError = error;
      conversionId = null;
      detachStatus();
      emit();
    } finally {
      creating = false;
      emit();
    }
  };

  const downloadDocx = async (opts?: { filename?: string }): Promise<void> => {
    if (!statusStore) {
      throw new Error('No conversion in progress');
    }
    await statusStore.downloadDocx(opts);
  };

  const retryConversion = async (): Promise<void> => {
    if (!conversionId) {
      return;
    }
    lastError = null;
    emit();
    try {
      const accepted = await client.retryConversion(conversionId);
      attachStatus(accepted.conversionId);
    } catch (error: unknown) {
      lastError = error;
      emit();
    }
  };

  const cancelConversion = async (): Promise<void> => {
    if (!conversionId) {
      return;
    }
    lastError = null;
    emit();
    try {
      await client.cancelConversion(conversionId);
      await statusStore?.refresh();
    } catch (error: unknown) {
      lastError = error;
      emit();
    }
  };

  const dispose = (): void => {
    listeners.clear();
    detachStatus();
    conversionId = null;
  };

  return {
    getSnapshot,
    subscribe,
    setFile,
    patchFields,
    getFields,
    submit,
    downloadDocx,
    retryConversion,
    cancelConversion,
    dispose,
  };
}

export type RunUploadConvertFlowResult = {
  conversionId: string;
  status: ConversionStatusSnapshot;
  blob: Blob;
};

/**
 * One-shot pipeline for scripts/tests: upload → poll to terminal → fetch DOCX bytes (no browser save).
 */
export async function runUploadConvertFlow(
  client: ConversionApiClient,
  file: File | Blob,
  fields: Omit<CreateConversionFormFields, 'file'>,
  flowOptions?: { pollIntervalMs?: number; signal?: AbortSignal }
): Promise<RunUploadConvertFlowResult> {
  const accepted = await client.createConversion({ ...fields, file });
  const store = useConversionStatus(client, accepted.conversionId, {
    pollIntervalMs: flowOptions?.pollIntervalMs,
  });
  try {
    const status = await waitForConversionTerminal(store, { signal: flowOptions?.signal });
    if (status.phase !== 'completed') {
      throw new Error(`Conversion finished with status: ${status.status?.status ?? 'unknown'}`);
    }
    const blob = await client.downloadDocx(accepted.conversionId);
    return { conversionId: accepted.conversionId, status, blob };
  } finally {
    store.dispose();
  }
}

/**
 * Same as {@link runUploadConvertFlow}, but triggers a browser download after the blob is fetched.
 */
export async function runUploadConvertFlowAndDownload(
  client: ConversionApiClient,
  file: File | Blob,
  fields: Omit<CreateConversionFormFields, 'file'>,
  flowOptions?: { pollIntervalMs?: number; signal?: AbortSignal; filename?: string }
): Promise<RunUploadConvertFlowResult> {
  const result = await runUploadConvertFlow(client, file, fields, flowOptions);
  const name =
    flowOptions?.filename ??
    (typeof File !== 'undefined' && file instanceof File
      ? `${file.name.replace(/\.[^.]+$/, '')}.docx`
      : `conversion-${result.conversionId}.docx`);
  triggerBrowserDownload(result.blob, name);
  return result;
}

export type MountUploadConvertPageOptions = {
  client?: ConversionApiClient;
  baseUrl?: string;
};

export type MountUploadConvertPageResult = {
  dispose: () => void;
};

/**
 * Minimal browser UI: upload, status, preview (Pretext layout), warnings, recovery, optional Dragon mode.
 */
export function mountUploadConvertPage(
  root: HTMLElement,
  options: MountUploadConvertPageOptions = {}
): MountUploadConvertPageResult {
  const client = options.client ?? new ConversionApiClient({ baseUrl: options.baseUrl });
  const model = createUploadConvertPageModel(client, {
    defaultFields: { generatePreview: true, strictFidelity: true },
  });
  const previewStore = createPreviewStore(client);
  const dragonToggle = createDragonPointerToggle();

  const layout = document.createElement('div');
  layout.className = 'md2docx-app';

  const toolbar = document.createElement('div');
  toolbar.className = 'md2docx-toolbar';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.md,.markdown,text/markdown';

  const convertBtn = document.createElement('button');
  convertBtn.type = 'button';
  convertBtn.textContent = 'Convert';

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.textContent = 'Download DOCX';

  const strictInput = document.createElement('input');
  strictInput.type = 'checkbox';
  strictInput.checked = true;
  const strictLabel = document.createElement('label');
  strictLabel.append(strictInput, document.createTextNode(' Strict fidelity'));

  const previewInput = document.createElement('input');
  previewInput.type = 'checkbox';
  previewInput.checked = true;
  const previewLabel = document.createElement('label');
  previewLabel.append(previewInput, document.createTextNode(' Generate preview'));

  toolbar.append(fileInput, convertBtn, downloadBtn, strictLabel, previewLabel);

  const statusEl = document.createElement('pre');
  statusEl.className = 'md2docx-status';

  const validationEl = document.createElement('p');
  validationEl.className = 'md2docx-validation';

  const recovery = createRecoveryActions(model, fileInput);

  const split = document.createElement('div');
  split.className = 'md2docx-split';

  const previewUi = createPreviewPane({
    store: previewStore,
    dragonToggle,
  });

  const warningsUi = createFidelityWarningsPanel();

  split.append(previewUi.root, warningsUi.root);

  const metricsEl = document.createElement('pre');
  metricsEl.className = 'md2docx-metrics';

  layout.append(toolbar, validationEl, statusEl, recovery.root, split, metricsEl);
  root.append(layout);

  const syncFields = (): void => {
    model.patchFields({
      strictFidelity: strictInput.checked,
      generatePreview: previewInput.checked,
    });
  };

  strictInput.addEventListener('change', syncFields);
  previewInput.addEventListener('change', syncFields);
  syncFields();

  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0] ?? null;
    model.setFile(f);
    if (f) {
      const issue = validateMarkdownUpload(f);
      validationEl.textContent = issue ? issue.message : '';
    } else {
      validationEl.textContent = '';
    }
  });

  convertBtn.addEventListener('click', () => {
    void model.submit();
  });

  downloadBtn.addEventListener('click', () => {
    void model.downloadDocx().catch((e: unknown) => {
      statusEl.textContent = `Download error: ${e instanceof Error ? e.message : String(e)}`;
    });
  });

  let lastSyncKey = '';

  const renderStatus = (): void => {
    const snap = model.getSnapshot();
    const lines: string[] = [
      `phase: ${snap.phase}`,
      `file: ${snap.fileLabel ?? '(none)'}`,
      `conversionId: ${snap.conversionId ?? '(none)'}`,
    ];
    if (snap.status?.status) {
      const st = snap.status.status;
      lines.push(`job: ${st.status}`);
      if (st.failure?.message) {
        lines.push(`failure: ${st.failure.message}`);
      }
    }
    statusEl.textContent = lines.join('\n');
    downloadBtn.disabled = !snap.canDownload;

    previewStore.setConversionId(snap.conversionId);
    const st = snap.status?.status?.status ?? '';
    const key = `${snap.conversionId}:${st}:${snap.phase}`;
    if (key !== lastSyncKey) {
      lastSyncKey = key;
      if (snap.conversionId && snap.phase !== 'idle' && snap.phase !== 'creating') {
        void previewStore.refreshAll();
      }
    }
  };

  const renderWarnings = (): void => {
    const ps = previewStore.getSnapshot();
    warningsUi.setWarnings(ps.warnings);
    if (ps.warningsError) {
      warningsUi.setStatus('Warnings request failed.');
    } else {
      warningsUi.setStatus(null);
    }
  };

  const renderMetrics = (): void => {
    metricsEl.textContent = JSON.stringify(getPreviewMetricsSnapshot(), null, 2);
  };

  const unsubModel = model.subscribe(() => {
    renderStatus();
    renderMetrics();
  });
  const unsubPreview = previewStore.subscribe(() => {
    renderWarnings();
    renderMetrics();
  });

  renderStatus();
  renderWarnings();
  renderMetrics();

  return {
    dispose(): void {
      unsubModel();
      unsubPreview();
      previewUi.dispose();
      warningsUi.dispose();
      recovery.dispose();
      model.dispose();
      previewStore.dispose();
      dragonToggle.dispose();
      layout.remove();
    },
  };
}

/**
 * Placeholder for a future routed page component. Returns `null` until a React runtime is wired.
 */
export function UploadConvertPage(props: { model: UploadConvertPageModel }): null {
  void props.model;
  return null;
}
