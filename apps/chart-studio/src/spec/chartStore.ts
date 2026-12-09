import type { Spec } from './spec';

/** The chart as saved in the browser: the spec and who last set what. */
export type SavedChart = { spec: Spec; editedPaths: string[]; modelPaths: string[] };

const chartKey = (datasetId: string) => `chart-studio:chart:${datasetId}`;
const DATASET_KEY = 'chart-studio:dataset';

/**
 * The chart is kept per dataset, next to that dataset's conversation, so a reload brings back the
 * chart the conversation was about. Anything that does not look like a saved chart is ignored.
 */
export function loadChart(datasetId: string): SavedChart | null {
  try {
    const saved = JSON.parse(localStorage.getItem(chartKey(datasetId)) ?? 'null') as SavedChart | null;
    const ok =
      saved !== null &&
      typeof saved.spec?.mark?.type === 'string' &&
      typeof saved.spec.encoding === 'object' &&
      saved.spec.encoding !== null &&
      Array.isArray(saved.editedPaths) &&
      Array.isArray(saved.modelPaths);
    return ok ? saved : null;
  } catch {
    return null;
  }
}

export function saveChart(datasetId: string, chart: SavedChart): void {
  try {
    localStorage.setItem(chartKey(datasetId), JSON.stringify(chart));
    localStorage.setItem(DATASET_KEY, datasetId);
  } catch {
    // Without storage the chart simply does not survive a reload.
  }
}

/** The dataset that was open last, if it is still one the app knows. */
export function lastDatasetId<T extends string>(known: readonly T[]): T | null {
  try {
    const saved = localStorage.getItem(DATASET_KEY);
    return known.includes(saved as T) ? (saved as T) : null;
  } catch {
    return null;
  }
}
