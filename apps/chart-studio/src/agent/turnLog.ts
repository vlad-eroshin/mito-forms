import type { Override, TurnSummary } from './protocol';

/** One exchange as shown in the agent panel and remembered across reloads. */
export type Turn = {
  id: string;
  user: string;
  assistant: string;
  /** How the turn ended as far as the chart is concerned. */
  outcome: 'answered' | 'chart_updated' | 'chart_repaired' | 'chart_rejected' | 'failed';
  /** Problems reported for a rejected spec or a failed request. */
  errors?: string[];
  overrides?: Override[];
  model?: string;
};

const key = (datasetId: string) => `chart-studio:turns:${datasetId}`;

/** The conversation is kept per dataset: a chat about cars means nothing for penguins. */
export function loadTurns(datasetId: string): Turn[] {
  try {
    return JSON.parse(localStorage.getItem(key(datasetId)) ?? '[]') as Turn[];
  } catch {
    return [];
  }
}

export function saveTurns(datasetId: string, turns: Turn[]): void {
  try {
    if (turns.length === 0) localStorage.removeItem(key(datasetId));
    else localStorage.setItem(key(datasetId), JSON.stringify(turns));
  } catch {
    // Without storage the conversation simply does not survive a reload.
  }
}

/** Turns sent to the model beyond this many are dropped, oldest first. The current spec carries the state. */
const MAX_TURNS_SENT = 12;

const CHART_NOTE: Partial<Record<Turn['outcome'], string>> = {
  chart_updated: 'applied',
  chart_repaired: 'applied after one repair',
  chart_rejected: 'rejected as invalid, chart left unchanged',
};

/** What later turns are told about earlier ones: the words and the outcome, never the specs. */
export function summarizeTurns(turns: Turn[]): TurnSummary[] {
  return turns
    .filter(turn => turn.outcome !== 'failed')
    .slice(-MAX_TURNS_SENT)
    .map(turn => ({
      user: turn.user,
      assistant: turn.assistant || '(no reply)',
      chart: CHART_NOTE[turn.outcome],
    }));
}
