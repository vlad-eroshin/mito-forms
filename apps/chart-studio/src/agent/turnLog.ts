import type { Override, TurnSummary } from './protocol';

/** One exchange as shown in the agent panel and remembered across reloads. */
export type Turn = {
  id: string;
  /** What the person typed. Empty for a turn started by a control. */
  user: string;
  /** Set when a control started the turn: a mark switch (the default kind) or "Fix this chart". */
  auto?: { kind?: 'mark_switch' | 'fix' | 'suggest'; from?: string; to?: string };
  assistant: string;
  /** How the turn ended as far as the chart is concerned. */
  outcome:
    | 'answered'
    | 'chart_updated'
    | 'chart_repaired'
    | 'chart_rejected'
    | 'failed'
    /** The person edited the chart again before the answer came back, so it was dropped. */
    | 'superseded'
    /** The person undid the model's layout and kept their own. */
    | 'undone';
  /** Problems reported for a rejected spec or a failed request. */
  errors?: string[];
  /** Hand edits the model changed and said so. */
  overrides?: Override[];
  /** Hand edits the model changed without saying so, which were put back. */
  restored?: string[];
  /** Hand edits the model changed without saying so that could not be put back. */
  forced?: string[];
  /** What became of a filter panel the model sent with this turn. */
  filters?: 'shown' | 'repaired' | 'rejected';
  /** Why the filter panel was rejected, or what was wrong before the repair. */
  filterErrors?: string[];
  /** Labels of the controls this turn brought into the contextual editor. */
  controlsAdded?: string[];
  /** What the turn did to the contextual editor, in the agent's words. Shown as part of its reply. */
  editorNote?: string;
  /** Controls the model proposed that could not be shown, each with the reason. */
  controlsRejected?: string[];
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
  undone: 'applied, then undone by the person, who kept their own layout',
};

/** What later turns are told about earlier ones: the words and the outcome, never the specs. */
export function summarizeTurns(turns: Turn[]): TurnSummary[] {
  return turns
    .filter(turn => turn.outcome !== 'failed' && turn.outcome !== 'superseded')
    .slice(-MAX_TURNS_SENT)
    .map(turn => {
      const notes = [CHART_NOTE[turn.outcome]];
      if (turn.filters) {
        notes.push(turn.filters === 'rejected' ? 'filter panel rejected as invalid, not shown' : 'filter panel shown');
      }
      if (turn.restored?.length) notes.push(`hand edits put back because they were not declared: ${turn.restored.join(', ')}`);
      return {
        user: !turn.auto
          ? turn.user
          : turn.auto.kind === 'fix'
            ? '(I pressed "Fix this chart".)'
            : turn.auto.kind === 'suggest'
              ? '(I opened this dataset for the first time.)'
            : `(I switched the mark from ${turn.auto.from} to ${turn.auto.to} using the controls.)`,
        assistant: turn.assistant || '(no reply)',
        chart: notes.filter(Boolean).join('; ') || undefined,
      };
    });
}
