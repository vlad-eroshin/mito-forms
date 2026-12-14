import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DataStatus, FormEditor, ResultFormat, type DataSourceState, type ParamsMap } from '@mito-forms/core';
import type { Trigger } from './agent/protocol';
import { runTurn } from './agent/runTurn';
import { loadTurns, saveTurns, type Turn } from './agent/turnLog';
import { AgentPanel, type Pending } from './components/AgentPanel';
import { Logo, PanelHeader } from './components/Brand';
import { ChartView } from './components/ChartView';
import { SpecPanel } from './components/SpecPanel';
import {
  buildControls,
  changedControlPaths,
  COLUMNS_SOURCE,
  editedControlPaths,
  withDefaultAggregate,
} from './controls/controls';
import { buildDeclaration } from './controls/declaration';
import { ModelChangedContext, studioRegistry } from './controls/registry';
import { DATASETS, getDatasetInfo, loadDataset, type DatasetId, type LoadedDataset } from './data/datasets';
import { applyFilters, type FilterModel, type FilterPanelState } from './filters/filters';
import { lastDatasetId, loadChart, loadFilters, markSuggested, saveChart, saveFilters, wasSuggested } from './spec/chartStore';
import type { Spec } from './spec/spec';

/**
 * Everything the app stores about the chart. The chart, the controls and the spec panel are all
 * derived from `spec`. The two path lists record who last set what:
 *   editedPaths  set by the person; the model must keep these or declare an override
 *   modelPaths   set by the model; shown with a marker until the person changes them
 */
type StudioState = { datasetId: DatasetId; spec: Spec; editedPaths: string[]; modelPaths: string[] };
type ChartState = Pick<StudioState, 'spec' | 'editedPaths' | 'modelPaths'>;

type StudioAction =
  | { type: 'selectDataset'; datasetId: DatasetId }
  | { type: 'userEdit'; spec: Spec; paths: string[] }
  | { type: 'modelEdit'; spec: Spec; changedPaths: string[]; releasedPaths: string[] }
  | { type: 'restore'; chart: ChartState }
  | { type: 'reset' };

const without = (list: string[], remove: string[]) => list.filter(item => !remove.includes(item));
const union = (list: string[], add: string[]) => Array.from(new Set([...list, ...add]));

function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'selectDataset':
      return openDataset(action.datasetId);
    case 'reset':
      return {
        datasetId: state.datasetId,
        spec: getDatasetInfo(state.datasetId).defaultSpec,
        editedPaths: [],
        modelPaths: [],
      };
    case 'userEdit':
      return {
        ...state,
        spec: action.spec,
        editedPaths: union(state.editedPaths, action.paths),
        modelPaths: without(state.modelPaths, action.paths),
      };
    case 'modelEdit': {
      // A hand edit the model took over is no longer the person's.
      const editedPaths = without(state.editedPaths, action.releasedPaths);
      return {
        ...state,
        spec: action.spec,
        editedPaths,
        modelPaths: without(union(state.modelPaths, action.changedPaths), editedPaths),
      };
    }
    case 'restore':
      return { ...state, ...action.chart };
  }
}

/** A dataset opens on the chart it was left with, or on its default chart the first time. */
function openDataset(datasetId: DatasetId): StudioState {
  const saved = loadChart(datasetId);
  return saved
    ? { datasetId, ...saved }
    : { datasetId, spec: getDatasetInfo(datasetId).defaultSpec, editedPaths: [], modelPaths: [] };
}

/** The app opens on the dataset that was open last. */
const initialState = (): StudioState => openDataset(lastDatasetId(DATASETS.map(d => d.id)) ?? DATASETS[0].id);

const AUTO_ARRANGE_KEY = 'chart-studio:auto-arrange';

// The A2UI renderer is loaded only when the agent has sent a panel to draw.
const FilterPanel = lazy(() => import('./a2ui/FilterPanel'));

/** A model layout the person can still take back, and what to go back to. */
type Undo = { turnId: string; result: Spec; previous: ChartState };

export function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, initialState);
  const { datasetId, spec, editedPaths, modelPaths } = state;
  const [dataset, setDataset] = useState<LoadedDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The spec is hidden until asked for, so the chart gets the full height of the column.
  const [showSpec, setShowSpec] = useState(false);
  // A chart with more categories than fit scrolls; this squeezes it into the frame instead.
  const [fitChart, setFitChart] = useState(false);
  const [chartScrolls, setChartScrolls] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDataset(null);
    setLoadError(null);
    loadDataset(datasetId).then(
      loaded => !cancelled && setDataset(loaded),
      (e: unknown) => !cancelled && setLoadError(e instanceof Error ? e.message : String(e))
    );
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  // The chart is saved with every change, next to this dataset's conversation.
  useEffect(() => saveChart(datasetId, { spec, editedPaths, modelPaths }), [datasetId, spec, editedPaths, modelPaths]);

  const controls = useMemo(() => (dataset ? buildControls(dataset.schema) : []), [dataset]);
  const declaration = useMemo(() => buildDeclaration(controls), [controls]);
  // The column schema, the same one the model is shown, feeds the column dropdowns.
  const dataSources = useMemo<{ [id: string]: DataSourceState }>(
    () => ({
      [COLUMNS_SOURCE]: {
        id: COLUMNS_SOURCE,
        status: dataset ? DataStatus.Loaded : DataStatus.Loading,
        resultFormat: ResultFormat.RecordsArray,
        data: dataset?.schema ?? [],
      },
    }),
    [dataset]
  );
  // Controls whose current path the model set, for the "set by model" marker.
  const modelChanged = useMemo(
    () => new Set(controls.filter(c => modelPaths.includes(c.path(spec))).map(c => c.name)),
    [controls, modelPaths, spec]
  );

  const info = getDatasetInfo(datasetId);
  const ready = dataset !== null && dataset.info.id === datasetId;

  // The agent's filter panel, per dataset: its A2UI messages and the values last set in it.
  const [filterPanel, setFilterPanel] = useState<FilterPanelState | null>(() => loadFilters(datasetId));
  const filterPanelRef = useRef(filterPanel);
  filterPanelRef.current = filterPanel;
  const commitFilters = useCallback(
    (next: FilterPanelState | null) => {
      filterPanelRef.current = next;
      setFilterPanel(next);
      saveFilters(datasetId, next);
    },
    [datasetId]
  );
  const handleFilterEdit = useCallback(
    (model: FilterModel) => {
      const current = filterPanelRef.current;
      if (current) commitFilters({ ...current, model });
    },
    [commitFilters]
  );
  // The chart draws the rows that pass the filters; the spec itself is never touched by them.
  const visibleRows = useMemo(
    () => (dataset ? applyFilters(dataset.rows, filterPanel?.model) : []),
    [dataset, filterPanel?.model]
  );

  // The conversation lives in the browser, one per dataset; the agent function keeps nothing.
  const [turns, setTurns] = useState<Turn[]>(() => loadTurns(datasetId));
  const [pending, setPending] = useState<Pending | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  // The chart as it was before a mark switch, kept on screen until the model has arranged the new one.
  const [heldSpec, setHeldSpec] = useState<Spec | null>(null);
  const [autoArrange, setAutoArrange] = useState(() => localStorage.getItem(AUTO_ARRANGE_KEY) !== 'off');
  const inFlight = useRef<{ controller: AbortController; auto: boolean } | null>(null);
  // Async turns read the newest state through these, not the values captured when they started.
  const stateRef = useRef(state);
  stateRef.current = state;
  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  useEffect(() => {
    setTurns(loadTurns(datasetId));
    setFilterPanel(loadFilters(datasetId));
    setPending(null);
    setUndo(null);
    setHeldSpec(null);
    // Switching dataset abandons a turn still in flight: its answer is about another dataset.
    return () => inFlight.current?.controller.abort();
  }, [datasetId]);

  const commitTurns = useCallback(
    (next: Turn[]) => {
      turnsRef.current = next;
      setTurns(next);
      saveTurns(datasetId, next);
    },
    [datasetId]
  );

  /** Run one turn against the given chart state and apply whatever comes back. */
  const startTurn = useCallback(
    async (message: string, chart: Pick<ChartState, 'spec' | 'editedPaths'>, trigger?: Trigger) => {
      if (!dataset || dataset.info.id !== datasetId) return;
      inFlight.current?.controller.abort();
      const controller = new AbortController();
      inFlight.current = { controller, auto: !!trigger };
      setPending(
        !trigger
          ? { auto: false, text: message }
          : {
              auto: true,
              text:
                trigger.type === 'fix'
                  ? 'Fixing the chart…'
                  : trigger.type === 'suggest'
                    ? 'Choosing a chart for this dataset…'
                    : 'Arranging the chart for the new mark…',
            }
      );
      // Only a mark switch holds the old chart on screen; anything else shows the chart as it is.
      if (trigger?.type !== 'mark_switch') setHeldSpec(null);
      try {
        const result = await runTurn(
          {
            message,
            datasetId,
            datasetFile: info.file,
            schema: dataset.schema,
            rows: dataset.rows,
            spec: chart.spec,
            editedPaths: chart.editedPaths,
            turns: turnsRef.current,
            trigger,
            filters: filterPanelRef.current?.model,
            latest: () => stateRef.current,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        // A starting chart that could not be fetched is not worth an error: the built-in one stays,
        // and the agent is asked again next time.
        const quiet = trigger?.type === 'suggest' && result.turn.outcome === 'failed';
        if (trigger?.type === 'suggest' && !quiet) markSuggested(datasetId);
        if (result.spec) {
          const before = stateRef.current;
          dispatch({
            type: 'modelEdit',
            spec: result.spec,
            changedPaths: changedControlPaths(controls, before.spec, result.spec),
            releasedPaths: result.releasedPaths ?? [],
          });
          // Only a layout the person did not ask for in words gets an undo.
          setUndo(trigger ? { turnId: result.turn.id, result: result.spec, previous: before } : null);
        }
        if (result.filterPanel) commitFilters(result.filterPanel);
        // An answer the person has already moved past is not worth a line in the conversation.
        if (result.turn.outcome !== 'superseded' && !quiet) commitTurns([...turnsRef.current, result.turn]);
        setPending(null);
        setHeldSpec(null);
        inFlight.current = null;
      } catch {
        // Aborted: replaced by a newer turn, or the dataset changed. Whoever aborted owns the panel now.
      }
    },
    [commitFilters, commitTurns, controls, dataset, datasetId, info.file]
  );

  const handleEdit = useCallback(
    (edited: Spec) => {
      // Work out what the person changed before any default is added on top of it.
      const paths = editedControlPaths(controls, spec, edited);
      const next = withDefaultAggregate(spec, edited);
      dispatch({ type: 'userEdit', spec: next, paths });
      const from = spec.mark.type;
      const to = next.mark.type;
      // A typed request in flight wins: its answer will be fitted to this edit when it lands.
      const chatBusy = inFlight.current !== null && !inFlight.current.auto;
      if (autoArrange && from !== to && !chatBusy) {
        // Keep showing the chart from before the first switch until the arranged one is ready.
        setHeldSpec(held => held ?? spec);
        void startTurn('', { spec: next, editedPaths: union(editedPaths, paths) }, { type: 'mark_switch', from, to });
      }
    },
    [autoArrange, controls, editedPaths, spec, startTurn]
  );

  // The first time a dataset opens, with nothing done to it yet, the agent picks the starting chart.
  const suggestTried = useRef(new Set<string>());
  useEffect(() => {
    if (!dataset || dataset.info.id !== datasetId || suggestTried.current.has(datasetId)) return;
    suggestTried.current.add(datasetId);
    const untouched =
      !wasSuggested(datasetId) &&
      turnsRef.current.length === 0 &&
      stateRef.current.editedPaths.length === 0 &&
      JSON.stringify(stateRef.current.spec) === JSON.stringify(info.defaultSpec);
    if (untouched) void startTurn('', { spec: stateRef.current.spec, editedPaths: [] }, { type: 'suggest' });
    else markSuggested(datasetId);
  }, [dataset, datasetId, info.defaultSpec, startTurn]);

  const handleSend = useCallback(
    (message: string) => void startTurn(message, { spec, editedPaths }),
    [editedPaths, spec, startTurn]
  );

  const handleFix = useCallback(
    () => void startTurn('', { spec, editedPaths }, { type: 'fix' }),
    [editedPaths, spec, startTurn]
  );

  const handleNewChat = useCallback(() => {
    commitTurns([]);
    setUndo(null);
  }, [commitTurns]);

  // The undo stays on offer only while the chart is still exactly what the model produced.
  const undoableTurnId = undo && undo.result === spec ? undo.turnId : null;
  const handleUndo = useCallback(() => {
    if (!undo) return;
    dispatch({ type: 'restore', chart: undo.previous });
    commitTurns(turnsRef.current.map(turn => (turn.id === undo.turnId ? { ...turn, outcome: 'undone' } : turn)));
    setUndo(null);
  }, [commitTurns, undo]);

  const toggleAutoArrange = useCallback((on: boolean) => {
    setAutoArrange(on);
    localStorage.setItem(AUTO_ARRANGE_KEY, on ? 'on' : 'off');
  }, []);

  return (
    // Fixed to the viewport so the page itself never scrolls: the toolbar stays put and each
    // column scrolls on its own. Below the minimum width the whole app scrolls sideways.
    <div className="fixed inset-0 overflow-x-auto overflow-y-hidden">
      <div className="flex h-full min-w-[1100px] flex-col">
        <header className="flex h-[52px] flex-none items-center gap-3.5 border-b border-bar-border bg-bar px-5 text-bar-foreground">
          <Logo size={26} />
          <div className="text-[15px] font-semibold tracking-[-0.015em]">Chart Studio</div>
          <div className="h-[18px] w-px bg-bar-border" />
          <label htmlFor="dataset" className="sr-only">
            Dataset
          </label>
          <select
            id="dataset"
            value={datasetId}
            onChange={e => dispatch({ type: 'selectDataset', datasetId: e.target.value as DatasetId })}
            className="cursor-pointer rounded-md border border-bar-border bg-bar-field px-2 py-1 font-mono text-[13px] text-bar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {DATASETS.map(d => (
              <option key={d.id} value={d.id}>
                {d.file}
              </option>
            ))}
          </select>
          <div className="font-mono text-[12px] text-bar-muted" data-testid="row-count">
            {ready
              ? `${visibleRows.length === dataset.rows.length ? '' : `${visibleRows.length} of `}${dataset.rows.length} rows · ${dataset.schema.length} columns`
              : 'loading…'}
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[280px] flex-none flex-col border-r border-border bg-card">
            <PanelHeader icon="controls" title="Chart controls" />
            {/* `relative` keeps the selects' hidden native inputs inside this scroll area. */}
            <div className="relative min-h-0 flex-1 overflow-y-auto">
            {ready && filterPanel && (
              <section aria-label="Filters" className="border-b border-panel-border" data-testid="filters">
                <div className="flex items-center justify-between gap-2 bg-muted px-4 py-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-strong">Filters</span>
                  <span className="font-mono text-[10.5px] text-muted-foreground" data-testid="filter-count">
                    {visibleRows.length} of {dataset.rows.length} rows
                  </span>
                  <button
                    type="button"
                    onClick={() => commitFilters(null)}
                    title="Remove the filter panel and show every row again"
                    className="cursor-pointer rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
                  >
                    Remove
                  </button>
                </div>
                <Suspense fallback={<div className="px-4 py-3 text-[12px] text-muted-foreground">Loading filters…</div>}>
                  {/* Keyed by its messages: a new panel from the agent starts a new surface. */}
                  <FilterPanel key={JSON.stringify(filterPanel.messages)} panel={filterPanel} onChange={handleFilterEdit} />
                </Suspense>
              </section>
            )}
            <div className="px-4 pb-[18px]">
            {ready && (
              <ModelChangedContext.Provider value={modelChanged}>
                <FormEditor<Spec>
                  key={datasetId}
                  editorMetadata={declaration}
                  initialData={spec}
                  data={spec}
                  onChange={handleEdit}
                  dataSourceStates={dataSources}
                  componentRegistry={studioRegistry}
                  contextParams={spec as ParamsMap}
                />
              </ModelChangedContext.Provider>
            )}
            </div>
            </div>
          </aside>

          <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
            <div className="flex flex-none items-baseline gap-2.5">
              <h1 className="m-0 text-base font-semibold tracking-[-0.01em]">{spec.title || 'Untitled chart'}</h1>
              <div className="font-mono text-xs text-faint">{info.file}</div>
              <label
                title="When you switch the mark, the agent picks the columns and settings that suit it"
                className="ml-auto flex cursor-pointer items-center gap-1.5 self-center text-[11px] text-muted-foreground"
              >
                <input
                  type="checkbox"
                  checked={autoArrange}
                  onChange={e => toggleAutoArrange(e.target.checked)}
                  className="cursor-pointer accent-[var(--primary)]"
                />
                Arrange for me when I change the mark
              </label>
              {chartScrolls && (
                <button
                  type="button"
                  aria-pressed={fitChart}
                  onClick={() => setFitChart(on => !on)}
                  title="This chart is larger than the space it has. Choose between scrolling it and squeezing it in."
                  className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
                >
                  {fitChart ? 'Scroll at full size' : 'Fit to space'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'reset' });
                  setUndo(null);
                }}
                disabled={!ready || pending !== null || spec === info.defaultSpec}
                title="Go back to this dataset's starting chart. The conversation is kept."
                className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted disabled:cursor-default disabled:opacity-40"
              >
                Reset chart
              </button>
              <button
                type="button"
                onClick={handleFix}
                disabled={!ready || pending !== null}
                title="Ask the agent to find and correct what is wrong with this chart"
                className={`cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted disabled:cursor-default disabled:opacity-40`}
              >
                Fix this chart
              </button>
              <button
                type="button"
                aria-expanded={showSpec}
                aria-controls="spec-panel"
                onClick={() => setShowSpec(open => !open)}
                className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
              >
                {showSpec ? 'Hide spec' : 'Show spec'}
              </button>
            </div>
            {loadError && (
              <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {loadError}
              </div>
            )}
            {ready && <ChartView spec={heldSpec ?? spec} rows={visibleRows} schema={dataset.schema} fit={fitChart} onScrollsChange={setChartScrolls} busy={pending?.auto ? pending.text : null} />}
            {showSpec && (
              <div id="spec-panel" className="flex-none">
                <SpecPanel spec={spec} />
              </div>
            )}
          </main>

          <AgentPanel
            schema={ready ? dataset.schema : []}
            editedPaths={editedPaths}
            turns={turns}
            pending={pending}
            disabled={!ready}
            undoableTurnId={undoableTurnId}
            onSend={handleSend}
            onNewChat={handleNewChat}
            onUndo={handleUndo}
          />
        </div>
      </div>
    </div>
  );
}
