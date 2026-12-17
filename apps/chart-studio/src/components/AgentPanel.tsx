import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { BUTTON } from './buttons';
import { PanelHeader } from './Brand';
import Markdown, { type Components } from 'react-markdown';
import { failuresAsJsonl, readFailures } from '../agent/failureLog';
import type { Turn } from '../agent/turnLog';
import type { ColumnSchema } from '../data/schema';

const TYPE_LABEL = { quantitative: 'number', nominal: 'category', ordinal: 'ordered', temporal: 'date' };

function describe(column: ColumnSchema) {
  if (column.min !== undefined && column.max !== undefined) return `${column.min} – ${column.max}`;
  return `${column.cardinality} values`;
}

const OUTCOME_NOTE: Partial<Record<Turn['outcome'], { text: string; tone: 'ok' | 'warn' | 'bad' }>> = {
  chart_updated: { text: 'Chart updated', tone: 'ok' },
  chart_repaired: { text: 'Chart updated after one repair', tone: 'warn' },
  chart_rejected: { text: 'Chart left unchanged: the proposal was not usable', tone: 'bad' },
  undone: { text: 'Undone: the earlier chart was kept', tone: 'warn' },
  failed: { text: 'No answer', tone: 'bad' },
};

/** What the panel shows while a turn is running. */
export type Pending = { text: string; auto: boolean };

const MARK_NAME: Record<string, string> = { point: 'Point', bar: 'Bar', line: 'Line', area: 'Area', rect: 'Heatmap', geoshape: 'Map', sankey: 'Sankey' };
const markName = (mark: string) => MARK_NAME[mark] ?? mark;

const TONE = {
  ok: 'text-emerald-700',
  warn: 'text-amber-700',
  bad: 'text-red-700',
};

/**
 * How Markdown in a reply is drawn, sized for the narrow panel. react-markdown builds React elements
 * and ignores raw HTML, so nothing the model writes is ever injected as markup.
 */
const MARKDOWN: Components = {
  p: ({ children }) => <p className="m-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  ul: ({ children }) => <ul className="m-0 flex list-disc flex-col gap-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="m-0 flex list-decimal flex-col gap-1 pl-4">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  h1: ({ children }) => <p className="m-0 font-semibold">{children}</p>,
  h2: ({ children }) => <p className="m-0 font-semibold">{children}</p>,
  h3: ({ children }) => <p className="m-0 font-semibold">{children}</p>,
  code: ({ children }) => <code className="rounded bg-muted px-1 py-px font-mono text-[11.5px]">{children}</code>,
  pre: ({ children }) => (
    <pre className="m-0 overflow-x-auto rounded-md bg-muted p-2 font-mono text-[11.5px] leading-normal [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
};

function TurnView({ turn, onUndo }: { turn: Turn; onUndo?: () => void }) {
  const note = OUTCOME_NOTE[turn.outcome];
  return (
    <li className="flex flex-col gap-1.5" data-testid="turn" data-outcome={turn.outcome}>
      {turn.auto ? (
        // Started by a control, not a message, so it is shown as an event in the conversation.
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {turn.auto.kind === 'suggest'
            ? 'You opened this dataset'
            : turn.auto.kind === 'fix'
            ? 'You asked to fix the chart'
            : `You switched ${markName(turn.auto.from ?? '')} to ${markName(turn.auto.to ?? '')}`}
          <span className="h-px flex-1 bg-border" />
        </div>
      ) : (
        <div className="self-end rounded-[9px] bg-primary px-3 py-1.5 text-[13px] leading-snug text-primary-foreground">
          {turn.user}
        </div>
      )}
      {(turn.assistant || turn.editorNote) && (
        <div
          data-testid="reply"
          className="flex flex-col gap-2 rounded-[9px] border border-border bg-background px-3 py-2 text-[13px] leading-normal"
        >
          {turn.assistant && <Markdown components={MARKDOWN}>{turn.assistant}</Markdown>}
          {turn.editorNote && (
            // What the turn did to the editor on the left, said where the person is already reading.
            <p className="m-0 flex gap-1.5 text-violet-900" data-testid="editor-note">
              <span aria-hidden="true" className="flex-none text-violet-400">←</span>
              <span>{turn.editorNote}</span>
            </p>
          )}
        </div>
      )}
      {note && <div className={`text-[11px] font-medium ${TONE[note.tone]}`}>{note.text}</div>}
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="cursor-pointer self-start rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
        >
          {turn.auto?.kind === 'suggest' ? 'Use the plain starting chart' : 'Keep my layout'}
        </button>
      )}
      {turn.restored && turn.restored.length > 0 && (
        <div className="text-[11px] text-muted-foreground">
          Kept your{' '}
          <code className="font-mono text-[10.5px]">{turn.restored.join(', ')}</code>: the model changed{' '}
          {turn.restored.length === 1 ? 'it' : 'them'} without saying so.
        </div>
      )}
      {turn.forced && turn.forced.length > 0 && (
        <div className="text-[11px] text-amber-700">
          The model changed your <code className="font-mono text-[10.5px]">{turn.forced.join(', ')}</code> without
          saying so, and its chart does not work with your {turn.forced.length === 1 ? 'value' : 'values'}.
        </div>
      )}
      {turn.overrides && turn.overrides.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[11px] text-muted-foreground">
          {turn.overrides.map(override => (
            <li key={override.path}>
              Changed your <code className="font-mono text-[10.5px]">{override.path}</code>
              {override.reason && `: ${override.reason}`}
            </li>
          ))}
        </ul>
      )}
      {!turn.editorNote && turn.controlsAdded && turn.controlsAdded.length > 0 && (
        // Turns stored before the agent said this itself.
        <div className="text-[11px] text-muted-foreground" data-testid="turn-controls">
          Added to the contextual editor: {turn.controlsAdded.slice(0, 5).join(', ')}
          {turn.controlsAdded.length > 5 ? ` and ${turn.controlsAdded.length - 5} more` : ''}.
        </div>
      )}
      {turn.controlsRejected && turn.controlsRejected.length > 0 && (
        <details className="text-[11px] text-amber-700">
          <summary className="cursor-pointer">Some controls it asked for could not be shown</summary>
          <ul className="mt-1 list-disc pl-4">
            {turn.controlsRejected.map(reason => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
      )}
      {turn.filters && (
        <div className={`text-[11px] ${turn.filters === 'rejected' ? 'text-amber-700' : 'text-muted-foreground'}`} data-testid="turn-filters">
          {turn.filters === 'shown' && 'Filters added above the chart.'}
          {turn.filters === 'repaired' && 'Filters added above the chart after one repair.'}
          {turn.filters === 'rejected' && 'The filters it sent were not valid, so none are shown.'}
        </div>
      )}
      {turn.filterErrors && turn.filterErrors.length > 0 && (
        <details className="text-[11px] text-muted-foreground">
          <summary className="cursor-pointer">
            {turn.filters === 'repaired' ? 'What was wrong with the panel the first time' : 'Details'}
          </summary>
          <ul className="mt-1 mb-0 flex list-disc flex-col gap-0.5 pl-4 font-mono text-[10.5px] leading-normal">
            {turn.filterErrors.map(error => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </details>
      )}
      {turn.errors && turn.errors.length > 0 && (
        <details className="text-[11px] text-muted-foreground">
          <summary className="cursor-pointer">
            {turn.outcome === 'chart_repaired' ? 'What was wrong the first time' : 'Details'}
          </summary>
          <ul className="mt-1 mb-0 flex list-disc flex-col gap-0.5 pl-4 font-mono text-[10.5px] leading-normal">
            {turn.errors.map(error => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function downloadFailures() {
  const url = URL.createObjectURL(new Blob([failuresAsJsonl()], { type: 'application/jsonl' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chart-studio-failures.jsonl';
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Right-hand column: the conversation with the model. Each turn sends the column summary below
 * (never the rows), the current spec and the list of hand edits.
 */
export function AgentPanel({
  schema,
  editedPaths,
  turns,
  pending,
  disabled,
  undoableTurnId,
  suggestions,
  onSend,
  onNewChat,
  onUndo,
}: {
  schema: ColumnSchema[];
  editedPaths: string[];
  turns: Turn[];
  /** The message being worked on, if any. */
  pending: Pending | null;
  disabled: boolean;
  /** The turn whose layout can still be taken back, if any. */
  undoableTurnId: string | null;
  /** Views the agent proposed for this chart; pressing one sends its prompt. */
  suggestions: { label: string; prompt: string }[];
  onSend: (message: string) => void;
  onNewChat: () => void;
  onUndo: () => void;
}) {
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  // Re-read on every change to the conversation: a turn is what adds failures.
  const failureCount = readFailures().length;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, pending?.text]);

  const busy = pending !== null;
  // A mark-switch arrangement can be interrupted by a typed request; a typed request cannot.
  const blocked = pending !== null && !pending.auto;
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const message = draft.trim();
    if (!message || blocked || disabled) return;
    setDraft('');
    onSend(message);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    // While a turn runs the panel announces itself: whatever started it, the answer will be here.
    <aside
      className={`relative flex w-[320px] flex-none flex-col border-l border-border bg-card${busy ? ' agent-wake' : ''}`}
      data-busy={busy || undefined}
    >
      <PanelHeader icon="agent" title="Agent">
        {busy && (
          <span
            data-testid="agent-working"
            className="flex items-center gap-1.5 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800"
          >
            <span aria-hidden="true" className="agent-pulse size-1.5 rounded-full bg-violet-500" />
            Working
          </span>
        )}
        <button
          type="button"
          onClick={onNewChat}
          disabled={busy || turns.length === 0}
          className={BUTTON.plain}
        >
          New chat
        </button>
      </PanelHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
        {turns.length === 0 && !busy && (
          <p className="m-0 text-[13px] leading-normal text-faint">
            Ask for a chart or a change, such as "show average horsepower by origin as bars". The chart and its
            controls update together.
          </p>
        )}
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {turns.map(turn => (
            <TurnView key={turn.id} turn={turn} onUndo={turn.id === undoableTurnId ? onUndo : undefined} />
          ))}
          {busy && (
            <li className="flex flex-col gap-1.5">
              {!pending.auto && (
                <div className="self-end rounded-[9px] bg-primary px-3 py-1.5 text-[13px] leading-snug text-primary-foreground">
                  {pending.text}
                </div>
              )}
              <div
                data-testid="turn-pending"
                role="status"
                className="flex items-center gap-2 self-start rounded-[9px] border border-violet-200 bg-violet-50 px-3 py-2 text-[13px] text-violet-900"
              >
                <span aria-hidden="true" className="agent-dots flex gap-1">
                  <i />
                  <i />
                  <i />
                </span>
                {pending.auto ? pending.text : 'Working on it…'}
              </div>
            </li>
          )}
        </ul>
        <div ref={end} className="h-3" />
      </div>

      <div className="flex flex-none flex-col gap-2.5 border-t border-border px-4 py-3">
        {suggestions.length > 0 && (
          <div className="flex flex-col gap-1.5" data-testid="suggestions">
            <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-strong">Look at next</div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map(suggestion => (
                <button
                  key={suggestion.label}
                  type="button"
                  disabled={disabled || pending !== null}
                  title={suggestion.prompt}
                  onClick={() => onSend(suggestion.prompt)}
                  className="cursor-pointer rounded-full border border-violet-200 bg-violet-50/60 px-2.5 py-1 text-left text-[12px] text-violet-900 transition-colors hover:border-violet-300 hover:bg-violet-100 disabled:cursor-default disabled:opacity-40"
                >
                  {suggestion.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <form onSubmit={submit} className="flex flex-col gap-1.5">
          <label htmlFor="agent-message" className="sr-only">
            Message to the agent
          </label>
          <textarea
            id="agent-message"
            rows={2}
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={disabled}
            placeholder="Describe a chart or a change"
            className="w-full resize-none rounded-[9px] border border-border bg-background px-3 py-2 text-[13px] leading-snug outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={blocked || disabled || draft.trim() === ''}
            className="cursor-pointer self-end rounded-md bg-primary px-3 py-1 text-[12px] font-medium text-primary-foreground disabled:cursor-default disabled:opacity-40"
          >
            Send
          </button>
        </form>

        <details className="text-[11px] text-muted-foreground">
          <summary className="cursor-pointer">
            What the model sees · {schema.length} columns · {editedPaths.length} hand edits
          </summary>
          <ul className="mt-1.5 mb-0 flex list-none flex-col gap-1 p-0">
            {schema.map(column => (
              <li key={column.name} className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground" title={column.name}>
                  {column.name}
                </span>
                <span className="flex-none">{TYPE_LABEL[column.type]}</span>
                <span className="w-[86px] flex-none truncate text-right font-mono text-[10.5px] text-faint">
                  {describe(column)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            Edited by hand:{' '}
            <span className="font-mono text-[10.5px]" data-testid="edited-paths">
              {editedPaths.length > 0 ? editedPaths.join(', ') : 'nothing yet'}
            </span>
          </div>
          <div className="mt-1 text-faint">The rows themselves are never sent.</div>
        </details>

        {failureCount > 0 && (
          <button
            type="button"
            onClick={downloadFailures}
            className="cursor-pointer self-start text-[11px] text-muted-foreground underline underline-offset-2"
          >
            Download failure log ({failureCount})
          </button>
        )}
      </div>
    </aside>
  );
}
