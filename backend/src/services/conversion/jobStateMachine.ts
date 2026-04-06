/**
 * Conversion job lifecycle statuses (see data-model ConversionJob).
 */
export const JOB_STATUSES = [
  "queued",
  "preprocessing",
  "converting",
  "completed",
  "failed",
  "cancelled",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export type TerminalJobStatus = "completed" | "failed" | "cancelled";

const TERMINAL: ReadonlySet<JobStatus> = new Set(["completed", "failed", "cancelled"]);

const ALLOWED: ReadonlyMap<JobStatus, ReadonlySet<JobStatus>> = new Map([
  ["queued", new Set(["preprocessing", "cancelled"])],
  ["preprocessing", new Set(["converting", "failed", "cancelled"])],
  ["converting", new Set(["completed", "failed", "cancelled"])],
  ["completed", new Set()],
  ["failed", new Set()],
  ["cancelled", new Set()],
]);

export class JobStateTransitionError extends Error {
  readonly from: JobStatus;
  readonly to: JobStatus;

  constructor(from: JobStatus, to: JobStatus, message: string) {
    super(message);
    this.name = "JobStateTransitionError";
    this.from = from;
    this.to = to;
  }
}

export function isTerminalStatus(status: JobStatus): status is TerminalJobStatus {
  return TERMINAL.has(status);
}

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  if (from === to) return true;
  return ALLOWED.get(from)?.has(to) ?? false;
}

/**
 * Returns the next status or throws if the transition is not allowed.
 */
export function assertTransition(from: JobStatus, to: JobStatus): JobStatus {
  if (!canTransition(from, to)) {
    throw new JobStateTransitionError(
      from,
      to,
      `Illegal job status transition: ${from} -> ${to}`
    );
  }
  return to;
}

/**
 * Applies a transition when allowed; returns false if `from === to` or terminal lock applies.
 */
export function tryTransition(from: JobStatus, to: JobStatus): JobStatus | null {
  if (from === to) return from;
  if (TERMINAL.has(from)) return null;
  if (!canTransition(from, to)) return null;
  return to;
}
