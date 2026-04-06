/**
 * Lightweight in-memory metrics for conversion and preview timings (extend with exporters as needed).
 */

const conversionPipelineDurationsMs: number[] = [];
const previewGenerationDurationsMs: number[] = [];

const MAX_SAMPLES = 500;

function pushCapped(bucket: number[], value: number): void {
  bucket.push(value);
  if (bucket.length > MAX_SAMPLES) {
    bucket.splice(0, bucket.length - MAX_SAMPLES);
  }
}

export function recordConversionPipelineDurationMs(ms: number): void {
  if (Number.isFinite(ms) && ms >= 0) {
    pushCapped(conversionPipelineDurationsMs, ms);
  }
}

export function recordPreviewGenerationDurationMs(ms: number): void {
  if (Number.isFinite(ms) && ms >= 0) {
    pushCapped(previewGenerationDurationsMs, ms);
  }
}

function avg(samples: number[]): number | null {
  if (!samples.length) return null;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

/** Snapshot for logs or debug endpoints (not wired to HTTP by default). */
export function getMetricsSnapshot(): {
  conversionPipeline: { count: number; avgMs: number | null; lastMs: number | null };
  previewGeneration: { count: number; avgMs: number | null; lastMs: number | null };
} {
  const lastConv =
    conversionPipelineDurationsMs.length > 0
      ? conversionPipelineDurationsMs[conversionPipelineDurationsMs.length - 1]!
      : null;
  const lastPrev =
    previewGenerationDurationsMs.length > 0
      ? previewGenerationDurationsMs[previewGenerationDurationsMs.length - 1]!
      : null;
  return {
    conversionPipeline: {
      count: conversionPipelineDurationsMs.length,
      avgMs: avg(conversionPipelineDurationsMs),
      lastMs: lastConv,
    },
    previewGeneration: {
      count: previewGenerationDurationsMs.length,
      avgMs: avg(previewGenerationDurationsMs),
      lastMs: lastPrev,
    },
  };
}

export async function withTimingMs<T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> {
  const started = performance.now();
  const result = await fn();
  const ms = Math.round(performance.now() - started);
  return { result, ms };
}
