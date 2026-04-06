export type RecoveryPagePhase =
  | 'idle'
  | 'creating'
  | 'tracking'
  | 'ready'
  | 'failed'
  | 'cancelled'
  | 'error';

export type RecoveryActionsModel = {
  getSnapshot: () => { phase: RecoveryPagePhase; conversionId: string | null; lastError: unknown | null };
  retryConversion: () => Promise<void>;
  cancelConversion: () => Promise<void>;
  setFile: (file: File | Blob | null) => void;
  subscribe: (listener: () => void) => () => void;
};

export type RecoveryActions = {
  root: HTMLElement;
  dispose: () => void;
};

/**
 * Retry, replace file, and cancel controls for failed or in-flight conversions.
 */
export function createRecoveryActions(
  model: RecoveryActionsModel,
  fileInput: HTMLInputElement
): RecoveryActions {
  const root = document.createElement('div');
  root.className = 'recovery-actions';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.textContent = 'Retry conversion';

  const replaceBtn = document.createElement('button');
  replaceBtn.type = 'button';
  replaceBtn.textContent = 'Replace file';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.textContent = 'Cancel job';

  const note = document.createElement('p');
  note.className = 'recovery-note';

  root.append(retryBtn, replaceBtn, cancelBtn, note);

  let unsub: (() => void) | null = null;

  const sync = (): void => {
    const snap = model.getSnapshot();
    const id = snap.conversionId;
    const phase = snap.phase;

    const showRetry = Boolean(id) && (phase === 'failed' || phase === 'error');
    const showCancel = Boolean(id) && (phase === 'tracking' || phase === 'creating');
    const showReplace = phase !== 'creating';

    retryBtn.hidden = !showRetry;
    cancelBtn.hidden = !showCancel;
    replaceBtn.hidden = !showReplace;

    if (snap.lastError instanceof Error) {
      note.textContent = snap.lastError.message;
      note.hidden = false;
    } else if (snap.lastError) {
      note.textContent = 'An error occurred.';
      note.hidden = false;
    } else {
      note.textContent = '';
      note.hidden = true;
    }
  };

  retryBtn.addEventListener('click', () => {
    void model.retryConversion();
  });

  replaceBtn.addEventListener('click', () => {
    model.setFile(null);
    fileInput.value = '';
    fileInput.click();
  });

  cancelBtn.addEventListener('click', () => {
    void model.cancelConversion();
  });

  unsub = model.subscribe(sync);
  sync();

  return {
    root,
    dispose(): void {
      unsub?.();
      unsub = null;
      root.remove();
    },
  };
}
