import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DataStatus, FormEditor, ResultFormat, type DataSourceState, type ParamsMap } from '@mito-forms/core';
import { runTurn } from './agent/runTurn';
import { loadTurns, saveTurns, type Turn } from './agent/turnLog';
import { AgentPanel } from './components/AgentPanel';
import { ChartView } from './components/ChartView';
import { SpecPanel } from './components/SpecPanel';
import { buildControls, COLUMNS_SOURCE, editedControlPaths } from './controls/controls';
import { buildDeclaration } from './controls/declaration';
import { studioRegistry } from './controls/registry';
import { DATASETS, getDatasetInfo, loadDataset, type DatasetId, type LoadedDataset } from './data/datasets';
import type { Spec } from './spec/spec';

/** Everything the app stores. The chart, the controls and the spec panel are all derived from it. */
type StudioState = { datasetId: DatasetId; spec: Spec; editedPaths: string[] };

type StudioAction =
  | { type: 'selectDataset'; datasetId: DatasetId }
  | { type: 'userEdit'; spec: Spec; paths: string[] }
  | { type: 'modelEdit'; spec: Spec };

function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'selectDataset':
      return { datasetId: action.datasetId, spec: getDatasetInfo(action.datasetId).defaultSpec, editedPaths: [] };
    case 'userEdit':
      return {
        ...state,
        spec: action.spec,
        editedPaths: Array.from(new Set([...state.editedPaths, ...action.paths])),
      };
    case 'modelEdit':
      // A validated spec from the model replaces the chart; hand-edit tracking is left alone.
      return { ...state, spec: action.spec };
  }
}

const initialState: StudioState = { datasetId: 'cars', spec: DATASETS[0].defaultSpec, editedPaths: [] };

export function App() {
  const [state, dispatch] = useReducer(studioReducer, initialState);
  const { datasetId, spec, editedPaths } = state;
  const [dataset, setDataset] = useState<LoadedDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The spec is hidden until asked for, so the chart gets the full height of the column.
  const [showSpec, setShowSpec] = useState(false);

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

  const handleEdit = useCallback(
    (next: Spec) => dispatch({ type: 'userEdit', spec: next, paths: editedControlPaths(controls, spec, next) }),
    [controls, spec]
  );

  const info = getDatasetInfo(datasetId);
  const ready = dataset !== null && dataset.info.id === datasetId;

  // The conversation lives in the browser, one per dataset; the agent function keeps nothing.
  const [turns, setTurns] = useState<Turn[]>(() => loadTurns(datasetId));
  const [pending, setPending] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    setTurns(loadTurns(datasetId));
    setPending(null);
    // Switching dataset abandons a turn still in flight: its answer is about another dataset.
    return () => inFlight.current?.abort();
  }, [datasetId]);

  const handleSend = useCallback(
    async (message: string) => {
      if (!dataset || dataset.info.id !== datasetId) return;
      const controller = new AbortController();
      inFlight.current = controller;
      setPending(message);
      try {
        const result = await runTurn(
          message,
          { datasetId, datasetFile: info.file, schema: dataset.schema, rows: dataset.rows, spec, editedPaths, turns },
          controller.signal
        );
        if (controller.signal.aborted) return;
        if (result.spec) dispatch({ type: 'modelEdit', spec: result.spec });
        const next = [...turns, result.turn];
        setTurns(next);
        saveTurns(datasetId, next);
        setPending(null);
      } catch {
        // Aborted by a dataset switch; the effect above has already reset the panel.
      }
    },
    [dataset, datasetId, info.file, spec, editedPaths, turns]
  );

  const handleNewChat = useCallback(() => {
    setTurns([]);
    saveTurns(datasetId, []);
  }, [datasetId]);

  return (
    // Fixed to the viewport so the page itself never scrolls: the toolbar stays put and each
    // column scrolls on its own. Below the minimum width the whole app scrolls sideways.
    <div className="fixed inset-0 overflow-x-auto overflow-y-hidden">
      <div className="flex h-full min-w-[1100px] flex-col">
        <header className="flex h-[52px] flex-none items-center gap-3.5 border-b border-border bg-card px-5">
          <div className="size-[18px] rounded-[5px] bg-primary" aria-hidden="true" />
          <div className="text-sm font-semibold tracking-[-0.01em]">Chart Studio</div>
          <div className="h-[18px] w-px bg-border" />
          <label htmlFor="dataset" className="sr-only">
            Dataset
          </label>
          <select
            id="dataset"
            value={datasetId}
            onChange={e => dispatch({ type: 'selectDataset', datasetId: e.target.value as DatasetId })}
            className="cursor-pointer rounded-md border border-border bg-card px-2 py-1 font-mono text-[13px]"
          >
            {DATASETS.map(d => (
              <option key={d.id} value={d.id}>
                {d.file}
              </option>
            ))}
          </select>
          <div className="font-mono text-[13px] text-muted-foreground" data-testid="row-count">
            {ready ? `${dataset.rows.length} rows · ${dataset.schema.length} columns` : 'loading…'}
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {/* `relative` keeps the selects' hidden native inputs inside this scroll area. */}
          <aside className="relative w-[280px] flex-none overflow-y-auto border-r border-border bg-card px-4 py-[18px]">
            <div className="mb-3.5 text-[13px] font-semibold">Chart controls</div>
            {ready && (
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
            )}
          </aside>

          <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
            <div className="flex flex-none items-baseline gap-2.5">
              <h1 className="m-0 text-base font-semibold tracking-[-0.01em]">{spec.title || 'Untitled chart'}</h1>
              <div className="font-mono text-xs text-faint">{info.file}</div>
              <button
                type="button"
                aria-expanded={showSpec}
                aria-controls="spec-panel"
                onClick={() => setShowSpec(open => !open)}
                className="ml-auto cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
              >
                {showSpec ? 'Hide spec' : 'Show spec'}
              </button>
            </div>
            {loadError && (
              <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {loadError}
              </div>
            )}
            {ready && <ChartView spec={spec} rows={dataset.rows} />}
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
            onSend={handleSend}
            onNewChat={handleNewChat}
          />
        </div>
      </div>
    </div>
  );
}
