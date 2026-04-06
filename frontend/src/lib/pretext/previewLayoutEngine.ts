import { layoutWithLines, prepareWithSegments, type LayoutLinesResult } from '@chenglou/pretext';
import type { PreviewSection } from '../../../../shared/types/conversion';
import { recordPreviewLayoutDuration } from './previewMetrics';

export type LaidOutPreviewSection = {
  section: PreviewSection;
  layout: LayoutLinesResult;
};

export type PreviewLayoutEngineOptions = {
  maxWidthPx: number;
  lineHeightPx: number;
  /** CSS font shorthand passed to Pretext measurement, e.g. "400 14px Inter, sans-serif". */
  fontCss: string;
};

/**
 * Runs Pretext `prepare` + `layoutWithLines` for each preview section so the UI can
 * render wrapped lines without DOM measurement reflow.
 */
export function layoutPreviewSections(
  sections: readonly PreviewSection[],
  options: PreviewLayoutEngineOptions
): LaidOutPreviewSection[] {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const { maxWidthPx, lineHeightPx, fontCss } = options;
  const out: LaidOutPreviewSection[] = [];
  for (const section of sections) {
    const prepared = prepareWithSegments(section.text, fontCss);
    const layout = layoutWithLines(prepared, maxWidthPx, lineHeightPx);
    out.push({ section, layout });
  }
  if (typeof performance !== 'undefined') {
    recordPreviewLayoutDuration(performance.now() - t0);
  }
  return out;
}
