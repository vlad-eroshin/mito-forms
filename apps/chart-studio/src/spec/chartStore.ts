import type { FilterPanelState } from '../filters/filters';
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

const suggestedKey = (datasetId: string) => `chart-studio:suggested:${datasetId}`;

/** Whether the agent has already been asked for this dataset's starting chart. It is asked once. */
export function wasSuggested(datasetId: string): boolean {
  try {
    return localStorage.getItem(suggestedKey(datasetId)) !== null;
  } catch {
    return true;
  }
}

export function markSuggested(datasetId: string): void {
  try {
    localStorage.setItem(suggestedKey(datasetId), '1');
  } catch {
    // Without storage the suggestion is simply asked for again next time.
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

const filtersKey = (datasetId: string) => `chart-studio:filters:${datasetId}`;

/** The filter panel is kept per dataset too: the agent's messages and the values last set in it. */
export function loadFilters(datasetId: string): FilterPanelState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(filtersKey(datasetId)) ?? 'null') as FilterPanelState | null;
    return saved && Array.isArray(saved.messages) && Array.isArray(saved.model?.filters) ? saved : null;
  } catch {
    return null;
  }
}

export function saveFilters(datasetId: string, panel: FilterPanelState | null): void {
  try {
    if (panel) localStorage.setItem(filtersKey(datasetId), JSON.stringify(panel));
    else localStorage.removeItem(filtersKey(datasetId));
  } catch {
    // Without storage the filters simply do not survive a reload.
  }
}

/**
 * Forget everything kept for one dataset: its chart, its conversation, its filters and the note
 * that the agent already suggested a starting chart. The next time it opens is a first time.
 */
export function forgetDataset(datasetId: string): void {
  for (const kind of ['chart', 'suggested', 'filters', 'turns']) {
    localStorage.removeItem(`chart-studio:${kind}:${datasetId}`);
  }
}
