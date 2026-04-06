import { layoutPreviewSections, type LaidOutPreviewSection } from '../../lib/pretext/previewLayoutEngine';
import { createDragonPointerRuntime, applyDragonLineInfluence } from '../dragon-pointer/dragonPointerRuntime';
import type { DragonPointerToggle } from '../dragon-pointer/DragonPointerToggle';
import type { PreviewStore } from './previewStore';

export type PreviewPaneOptions = {
  store: PreviewStore;
  dragonToggle: DragonPointerToggle | null;
  title?: string;
  /** Default 16px / 1.5 line-height. */
  fontCss?: string;
};

export type PreviewPane = {
  root: HTMLElement;
  dispose: () => void;
};

const DEFAULT_FONT = '400 15px ui-sans-serif, system-ui, sans-serif';

/**
 * Dynamic preview: Pretext line layout rendered as DOM, optional Dragon canvas + line nudge.
 */
export function createPreviewPane(options: PreviewPaneOptions): PreviewPane {
  const title = options.title ?? 'Preview';
  const fontCss = options.fontCss ?? DEFAULT_FONT;

  const root = document.createElement('section');
  root.className = 'preview-pane';

  const header = document.createElement('header');
  header.className = 'preview-pane-header';

  const h = document.createElement('h2');
  h.textContent = title;

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.textContent = 'Refresh preview';

  const meta = document.createElement('span');
  meta.className = 'preview-meta';

  header.append(h, refreshBtn);
  if (options.dragonToggle) {
    header.append(options.dragonToggle.root);
  }
  header.append(meta);

  const stage = document.createElement('div');
  stage.className = 'preview-stage';

  const scroll = document.createElement('div');
  scroll.className = 'preview-scroll';

  const canvas = document.createElement('canvas');
  canvas.className = 'preview-dragon-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  stage.append(scroll, canvas);

  const status = document.createElement('p');
  status.className = 'preview-status';

  root.append(header, stage, status);

  const dragon = createDragonPointerRuntime(canvas, {
    reducedMotion: () => options.dragonToggle?.isReducedMotionPreferred() ?? true,
    enabled: () => options.dragonToggle?.getEnabled() ?? false,
  });

  let lineEls: HTMLElement[] = [];
  let lastPointer: { x: number; y: number } | null = null;

  const relayout = (): void => {
    const snap = options.store.getSnapshot();
    scroll.replaceChildren();
    lineEls = [];

    if (!snap.preview || snap.preview.sections.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'preview-empty';
      empty.textContent = snap.conversionId ? 'No preview sections yet.' : 'Start a conversion to load preview.';
      scroll.append(empty);
      return;
    }

    const pad = 24;
    const maxWidth = Math.max(120, scroll.clientWidth - pad);
    const laidOut: LaidOutPreviewSection[] = layoutPreviewSections(snap.preview.sections, {
      maxWidthPx: maxWidth,
      lineHeightPx: 22,
      fontCss,
    });

    for (const block of laidOut) {
      const article = document.createElement('article');
      article.className = `preview-section preview-type-${block.section.type}`;
      article.dataset.sectionId = block.section.id;

      const label = document.createElement('div');
      label.className = 'preview-section-label';
      label.textContent = block.section.type;

      const body = document.createElement('div');
      body.className = 'preview-section-body';

      for (const line of block.layout.lines) {
        const lineEl = document.createElement('div');
        lineEl.className = 'preview-line';
        lineEl.textContent = line.text;
        lineEls.push(lineEl);
        body.append(lineEl);
      }

      article.append(label, body);
      scroll.append(article);
    }
  };

  const updateMeta = (): void => {
    const snap = options.store.getSnapshot();
    const parts: string[] = [];
    if (snap.lastPreviewAt) {
      parts.push(`preview: ${new Date(snap.lastPreviewAt).toLocaleTimeString()}`);
    }
    if (snap.phase === 'loading') {
      parts.push('loading');
    }
    meta.textContent = parts.join(' | ');
  };

  const updateStatus = (): void => {
    const snap = options.store.getSnapshot();
    if (snap.previewError && snap.warningsError) {
      status.textContent = 'Preview and warnings could not be loaded.';
      status.className = 'preview-status preview-status-error';
      return;
    }
    if (snap.previewError) {
      status.textContent = 'Preview not available (job may still be preparing).';
      status.className = 'preview-status preview-status-warn';
      return;
    }
    if (snap.warningsError) {
      status.textContent = 'Warnings not available.';
      status.className = 'preview-status preview-status-warn';
      return;
    }
    status.textContent = '';
    status.className = 'preview-status';
  };

  const render = (): void => {
    relayout();
    updateMeta();
    updateStatus();
    applyDragonLineInfluence(
      lineEls,
      lastPointer,
      options.dragonToggle?.getEnabled() ?? false,
      options.dragonToggle?.isReducedMotionPreferred() ?? true
    );
  };

  const unsubStore = options.store.subscribe(render);
  const unsubDragon = options.dragonToggle?.subscribe(() => {
    render();
    if (!options.dragonToggle?.getEnabled()) {
      dragon.stop();
    } else {
      dragon.start();
    }
  });

  refreshBtn.addEventListener('click', () => {
    void options.store.refreshAll();
  });

  const onMove = (ev: PointerEvent): void => {
    lastPointer = { x: ev.clientX, y: ev.clientY };
    dragon.setPointer(ev.clientX, ev.clientY);
    applyDragonLineInfluence(
      lineEls,
      lastPointer,
      options.dragonToggle?.getEnabled() ?? false,
      options.dragonToggle?.isReducedMotionPreferred() ?? true
    );
  };

  const onLeave = (): void => {
    lastPointer = null;
    applyDragonLineInfluence(
      lineEls,
      null,
      options.dragonToggle?.getEnabled() ?? false,
      options.dragonToggle?.isReducedMotionPreferred() ?? true
    );
  };

  scroll.addEventListener('pointermove', onMove);
  scroll.addEventListener('pointerleave', onLeave);

  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          render();
        })
      : null;
  ro?.observe(scroll);

  if (options.dragonToggle?.getEnabled()) {
    dragon.start();
  }

  render();

  return {
    root,
    dispose(): void {
      unsubStore();
      unsubDragon?.();
      ro?.disconnect();
      scroll.removeEventListener('pointermove', onMove);
      scroll.removeEventListener('pointerleave', onLeave);
      dragon.dispose();
      root.remove();
    },
  };
}
