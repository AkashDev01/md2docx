export type MetricBucket = {
  count: number;
  totalMs: number;
  maxMs: number;
};

const previewFetchMs: MetricBucket = { count: 0, totalMs: 0, maxMs: 0 };
const warningsFetchMs: MetricBucket = { count: 0, totalMs: 0, maxMs: 0 };
const conversionCreateMs: MetricBucket = { count: 0, totalMs: 0, maxMs: 0 };
const previewLayoutMs: MetricBucket = { count: 0, totalMs: 0, maxMs: 0 };

function bump(bucket: MetricBucket, durationMs: number): void {
  bucket.count += 1;
  bucket.totalMs += durationMs;
  if (durationMs > bucket.maxMs) {
    bucket.maxMs = durationMs;
  }
}

export function recordPreviewFetchDuration(durationMs: number): void {
  bump(previewFetchMs, durationMs);
}

export function recordWarningsFetchDuration(durationMs: number): void {
  bump(warningsFetchMs, durationMs);
}

export function recordConversionCreateDuration(durationMs: number): void {
  bump(conversionCreateMs, durationMs);
}

export function recordPreviewLayoutDuration(durationMs: number): void {
  bump(previewLayoutMs, durationMs);
}

export type PreviewMetricsSnapshot = {
  previewFetchMs: MetricBucket;
  warningsFetchMs: MetricBucket;
  conversionCreateMs: MetricBucket;
  previewLayoutMs: MetricBucket;
};

export function getPreviewMetricsSnapshot(): PreviewMetricsSnapshot {
  return {
    previewFetchMs: { ...previewFetchMs },
    warningsFetchMs: { ...warningsFetchMs },
    conversionCreateMs: { ...conversionCreateMs },
    previewLayoutMs: { ...previewLayoutMs },
  };
}

export function resetPreviewMetrics(): void {
  for (const b of [previewFetchMs, warningsFetchMs, conversionCreateMs, previewLayoutMs]) {
    b.count = 0;
    b.totalMs = 0;
    b.maxMs = 0;
  }
}
