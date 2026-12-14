import { FAILURE_LOG_ENDPOINT } from './protocol';

/**
 * A record of everything the model got wrong. Failures are the most useful output of this demo,
 * so they are captured automatically rather than left to memory.
 *
 * Each entry is kept in localStorage (so a deployed build can export them) and, in development,
 * also appended to `failure-log.jsonl` next to the app.
 */
export type FailureKind =
  /** A `set_chart` spec failed validation and was sent back for repair. */
  | 'spec_rejected'
  /** The repaired spec failed too; the chart was left as it was. */
  | 'repair_failed'
  /** The spec changed values the person set by hand without declaring them as overrides. */
  | 'undeclared_override'
  /** `set_filters` messages failed validation and were sent back for repair. */
  | 'filters_rejected'
  /** The repaired filter messages failed too; no panel was shown. */
  | 'filter_repair_failed'
  /** The request to the model did not produce an answer. */
  | 'request_failed';

export type FailureEntry = {
  at: string;
  kind: FailureKind;
  datasetId: string;
  model?: string;
  message: string;
  errors: string[];
  rejectedSpec?: unknown;
};

const STORAGE_KEY = 'chart-studio:failures';
const MAX_STORED = 200;

export function readFailures(): FailureEntry[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as FailureEntry[];
  } catch {
    return [];
  }
}

export function logFailure(entry: Omit<FailureEntry, 'at'>): FailureEntry {
  const full: FailureEntry = { at: new Date().toISOString(), ...entry };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...readFailures(), full].slice(-MAX_STORED)));
  } catch {
    // Storage full or unavailable: the dev-server copy below is still written.
  }
  if (import.meta.env.DEV) {
    void fetch(FAILURE_LOG_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(full),
    }).catch(() => undefined);
  }
  return full;
}

/** The stored failures as a JSON Lines file, for download. */
export function failuresAsJsonl(): string {
  return readFailures()
    .map(entry => JSON.stringify(entry))
    .join('\n');
}
