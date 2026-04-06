import type { FidelityWarning } from '../../../../shared/types/fidelityWarning';

export type FidelityWarningsPanel = {
  root: HTMLElement;
  setWarnings: (warnings: readonly FidelityWarning[]) => void;
  setStatus: (text: string | null) => void;
  dispose: () => void;
};

function severityClass(severity: FidelityWarning['severity']): string {
  switch (severity) {
    case 'high':
      return 'fw-sev-high';
    case 'warning':
      return 'fw-sev-warn';
    default:
      return 'fw-sev-info';
  }
}

/**
 * Renders fidelity warnings with source location for mapping back to markdown sections.
 */
export function createFidelityWarningsPanel(title = 'Fidelity warnings'): FidelityWarningsPanel {
  const root = document.createElement('section');
  root.className = 'fidelity-warnings-panel';

  const heading = document.createElement('h2');
  heading.textContent = title;

  const status = document.createElement('p');
  status.className = 'fw-status';
  status.hidden = true;

  const list = document.createElement('ul');
  list.className = 'fw-list';

  root.append(heading, status, list);

  const setStatus = (text: string | null): void => {
    if (!text) {
      status.hidden = true;
      status.textContent = '';
      return;
    }
    status.hidden = false;
    status.textContent = text;
  };

  const setWarnings = (warnings: readonly FidelityWarning[]): void => {
    list.replaceChildren();
    if (warnings.length === 0) {
      const li = document.createElement('li');
      li.className = 'fw-empty';
      li.textContent = 'No warnings.';
      list.append(li);
      return;
    }
    for (const w of warnings) {
      const li = document.createElement('li');
      li.className = `fw-item ${severityClass(w.severity)}`;

      const loc = document.createElement('div');
      loc.className = 'fw-loc';
      loc.textContent = w.sourceLocation;

      const msg = document.createElement('div');
      msg.className = 'fw-msg';
      msg.textContent = w.message;

      const meta = document.createElement('div');
      meta.className = 'fw-meta';
      meta.textContent = `${w.category} / ${w.severity}`;

      li.append(loc, msg, meta);
      list.append(li);
    }
  };

  return {
    root,
    setWarnings,
    setStatus,
    dispose(): void {
      root.remove();
    },
  };
}
