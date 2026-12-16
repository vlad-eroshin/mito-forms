import type { FilterPanelState } from '../filters/filters';
import { EMPTY_AGENT_EDITOR, type AgentEditorState } from '../controls/extraControls';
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

const controlsKey = (datasetId: string) => `chart-studio:controls:${datasetId}`;

/** The contextual editor (its rows and its suggestions) is kept per dataset, with the chart it was made for. */
export function loadAgentEditor(datasetId: string): AgentEditorState {
  try {
    const saved = JSON.parse(localStorage.getItem(controlsKey(datasetId)) ?? 'null') as Partial<AgentEditorState> | null;
    if (!saved || !Array.isArray(saved.groups)) return EMPTY_AGENT_EDITOR;
    return {
      groups: saved.groups.filter(g => g && typeof g.element === 'string' && Array.isArray(g.rows)),
      suggestions: Array.isArray(saved.suggestions) ? saved.suggestions : [],
      ...(saved.byApp ? { byApp: true } : {}),
    };
  } catch {
    return EMPTY_AGENT_EDITOR;
  }
}

export function saveAgentEditor(datasetId: string, editor: AgentEditorState): void {
  try {
    if (editor.groups.length + editor.suggestions.length > 0) localStorage.setItem(controlsKey(datasetId), JSON.stringify(editor));
    else localStorage.removeItem(controlsKey(datasetId));
  } catch {
    // Without storage the contextual editor simply does not survive a reload.
  }
}

/**
 * Forget everything kept for one dataset: its chart, its conversation, its filters, its contextual editor and the note
 * that the agent already suggested a starting chart. The next time it opens is a first time.
 */
export function forgetDataset(datasetId: string): void {
  for (const kind of ['chart', 'suggested', 'filters', 'turns', 'controls']) {
    localStorage.removeItem(`chart-studio:${kind}:${datasetId}`);
  }
}
