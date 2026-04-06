export type DragonPointerToggle = {
  root: HTMLElement;
  getEnabled: () => boolean;
  setEnabled: (next: boolean) => void;
  isReducedMotionPreferred: () => boolean;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
};

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Checkbox control for Dragon overlay. Honors `prefers-reduced-motion` by disabling
 * the feature when the user requests reduced motion.
 */
export function createDragonPointerToggle(label = 'Dragon pointer mode'): DragonPointerToggle {
  const root = document.createElement('label');
  root.className = 'dragon-pointer-toggle';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.disabled = readReducedMotion();

  const span = document.createElement('span');
  span.textContent = label;

  root.append(input, document.createTextNode(' '), span);

  const listeners = new Set<() => void>();
  let enabled = false;

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const mq =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const onMq = (): void => {
    const reduced = readReducedMotion();
    input.disabled = reduced;
    if (reduced) {
      enabled = false;
      input.checked = false;
    }
    emit();
  };

  mq?.addEventListener('change', onMq);

  input.addEventListener('change', () => {
    if (input.disabled) {
      return;
    }
    enabled = input.checked;
    emit();
  });

  return {
    root,
    getEnabled: () => enabled && !readReducedMotion(),
    setEnabled(next: boolean): void {
      if (readReducedMotion()) {
        enabled = false;
        input.checked = false;
        emit();
        return;
      }
      enabled = next;
      input.checked = next;
      emit();
    },
    isReducedMotionPreferred: readReducedMotion,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose(): void {
      mq?.removeEventListener('change', onMq);
      listeners.clear();
    },
  };
}
