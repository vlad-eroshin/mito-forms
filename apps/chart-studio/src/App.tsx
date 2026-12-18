import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DataStatus, FormEditor, ResultFormat, type DataSourceState, type ParamsMap } from '@mito-forms/core';
import type { Trigger } from './agent/protocol';
import { runTurn } from './agent/runTurn';
import { ACCESS_LOST, checkAccess } from './agent/access';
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
  FULL_FIELDSETS,
  withDefaultAggregate,
} from './controls/controls';
import { buildDeclaration } from './controls/declaration';
import { ArrivalContext, ModelChangedContext, NO_ARRIVAL, RemoveControlContext, SectionContext, studioRegistry, type Arrival, type SectionActions } from './controls/registry';
import {
  baselinePanel,
  extendPanel,
  buildPanelControls,
  checkSuggestions,
  describeEditorChange,
  groupFieldset,
  groupKey,
  groupTitle,
  isUse,
  resolvePanel,
  rowLabel,
  rowName,
  type AgentEditorState,
  type EditorChange,
  type PanelGroup,
} from './controls/extraControls';
import { buildLibrary, fullEditorControls } from './controls/library';
import { exceptOnSankey } from './controls/sankeyControls';
import { BUTTON } from './components/buttons';
import { ADVANCED, chartShape } from './controls/panelBaseline';
import { DATASETS, getDatasetInfo, loadDataset, type DatasetId, type LoadedDataset } from './data/datasets';
import {
  addFilter,
  addableColumns,
  MODEL_MARK,
  originsAfterAgent,
  originsAfterEdit,
  removeFilter,
  wideOpenFilter,
} from './filters/filterMessages';
import { rendererCatalog } from './a2ui/catalogInfo';
import { applyFilters, filterHistograms, listCategories, openUp, type FilterModel, type FilterPanelState } from './filters/filters';
import { forgetDataset, lastDatasetId, loadChart, loadAgentEditor, loadFilters, saveAgentEditor, markSuggested, saveChart, saveFilters, wasSuggested } from './spec/chartStore';
import type { Spec } from './spec/spec';
import { withMarkShape } from './spec/markShape';
import { isSankey, sankeyTitle, stagesOf } from './spec/sankey';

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
const FILTERS_OPEN_KEY = 'chart-studio:filters-open';
const EDITOR_TAB_KEY = 'chart-studio:editor-tab';
const TAILOR_REQUEST = 'Set up the contextual editor for this chart.';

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

  // The contextual editor for this dataset, as data: the rows the model chose and the charts it suggests next.
  const [agentEditor, setAgentEditor] = useState<AgentEditorState>(() => loadAgentEditor(datasetId));
  const agentEditorRef = useRef(agentEditor);
  agentEditorRef.current = agentEditor;
  const commitAgentEditor = useCallback(
    (next: AgentEditorState) => {
      agentEditorRef.current = next;
      setAgentEditor(next);
      saveAgentEditor(datasetId, next);
    },
    [datasetId]
  );
  // What a turn has just added to the editor, held long enough to be seen coming in.
  const [arrival, setArrival] = useState<Arrival>(NO_ARRIVAL);
  const arrivalTimer = useRef<number | undefined>(undefined);
  const announce = useCallback((groups: PanelGroup[], change: EditorChange) => {
    const fresh = new Map<string, number>();
    const grown = new Map<string, number>();
    // One sequence down the panel: each section that changed comes in after the one above it.
    let order = 0;
    groups.forEach((group, index) => {
      if (change.sections.includes(groupKey(group))) fresh.set(groupFieldset(index), order++);
      else if (change.grown.includes(groupKey(group))) grown.set(groupFieldset(index), order++);
    });
    window.clearTimeout(arrivalTimer.current);
    setArrival({ sections: fresh, grown, rows: new Set(change.rows) });
    arrivalTimer.current = window.setTimeout(() => setArrival(NO_ARRIVAL), order * 300 + 1800);
  }, []);
  const removeAgentRow = useCallback(
    (name: string) =>
      commitAgentEditor({
        ...agentEditorRef.current,
        groups: agentEditorRef.current.groups
          .map(group => ({ ...group, rows: group.rows.filter(row => rowName(row) !== name) }))
          .filter(group => group.rows.length > 0),
      }),
    [commitAgentEditor]
  );
  // Sections the person folded or opened by hand, by group. They outlive a rebuilt editor.
  const folded = useRef<Record<string, boolean>>({});
  // Sections whose "More options" switch is on, by group.
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  // Filled in below, once the controls are known; read by the section headers through this ref.
  const heldBack = useRef<Record<string, number>>({});
  const moreOpenRef = useRef(moreOpen);
  moreOpenRef.current = moreOpen;
  const sectionActions = useMemo<SectionActions>(() => {
    const at = (fieldset: string) => agentEditorRef.current.groups.findIndex((_, i) => groupFieldset(i) === fieldset);
    return {
      onFold: (fieldset, collapsed) => {
        const group = agentEditorRef.current.groups[at(fieldset)];
        if (group) folded.current[groupKey(group)] = collapsed;
      },
      more: fieldset => {
        const group = agentEditorRef.current.groups[at(fieldset)];
        const count = heldBack.current[fieldset] ?? 0;
        return group && count > 0 ? { count, on: !!moreOpenRef.current[groupKey(group)] } : null;
      },
      onMore: fieldset => {
        const group = agentEditorRef.current.groups[at(fieldset)];
        if (group) setMoreOpen(open => ({ ...open, [groupKey(group)]: !open[groupKey(group)] }));
      },
      onRemove: fieldset => {
        const index = at(fieldset);
        if (index < 0) return;
        commitAgentEditor({
          ...agentEditorRef.current,
          groups: agentEditorRef.current.groups.filter((_, i) => i !== index),
        });
      },
    };
  }, [commitAgentEditor]);
  // Which editor is showing on the left: the model's short one, or the full list.
  const [editorTab, setEditorTab] = useState<'agent' | 'full'>(() =>
    localStorage.getItem(EDITOR_TAB_KEY) === 'full' ? 'full' : 'agent'
  );
  const chooseEditorTab = (tab: 'agent' | 'full') => {
    setEditorTab(tab);
    localStorage.setItem(EDITOR_TAB_KEY, tab);
  };
  const builtIn = useMemo(() => (dataset ? buildControls(dataset.schema) : []), [dataset]);
  // Everything the contextual editor can use by name: the full editor's controls and the option library.
  const catalog = useMemo(() => [...builtIn, ...exceptOnSankey(buildLibrary())], [builtIn]);
  const allAgentControls = useMemo(() => buildPanelControls(agentEditor.groups, catalog), [agentEditor.groups, catalog]);
  // An advanced option waits behind its section's switch, unless someone has set it: what the model
  // or the person touched stays in sight.
  const touched = [...modelPaths, ...editedPaths].join();
  const agentControls = useMemo(() => {
    const set = touched.split(',');
    const counts: Record<string, number> = {};
    const shown = allAgentControls.filter(control => {
      if (!ADVANCED.has(control.name) || set.includes(control.path(spec))) return true;
      counts[control.fieldset] = (counts[control.fieldset] ?? 0) + 1;
      const group = agentEditor.groups.find((_, i) => groupFieldset(i) === control.fieldset);
      return !!group && !!moreOpen[groupKey(group)];
    });
    heldBack.current = counts;
    return shown;
    // `spec` is read only for paths, which change with the chart's shape, as `touched` does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentEditor.groups, allAgentControls, moreOpen, touched]);
  // Every control on either tab, each once: what the hand-edit and "set by model" bookkeeping reads.
  const controls = useMemo(
    () => [...catalog, ...allAgentControls.filter(c => !catalog.some(b => b.name === c.name))],
    [allAgentControls, catalog]
  );
  const declaration = useMemo(() => buildDeclaration(fullEditorControls(builtIn), { fieldsets: FULL_FIELDSETS }), [builtIn]);
  // Section titles name the column each element is bound to, so they follow the spec.
  const agentTitles = agentEditor.groups.map(group => groupTitle(group, spec)).join('|');
  const agentDeclaration = useMemo(
    () =>
      buildDeclaration(agentControls, {
        removable: true,
        fieldsets: agentEditor.groups.map((group, index) => ({
          name: groupFieldset(index),
          title: agentTitles.split('|')[index],
          collapsed: folded.current[groupKey(group)] ?? group.open === false,
        })),
      }),
    [agentControls, agentEditor.groups, agentTitles]
  );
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
  // The contextual editor is never empty: until the model has shaped it, the app builds one by rule for
  // the chart on screen, as soon as the dataset is open.
  const agentEditorEmpty = agentEditor.groups.length === 0;
  useEffect(() => {
    if (!ready || !agentEditorEmpty) return;
    const groups = baselinePanel(spec, catalog);
    if (groups.length > 0) commitAgentEditor({ ...agentEditorRef.current, groups, byApp: true });
    // Only an empty editor is filled; later chart changes extend it where they are made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, agentEditorEmpty, datasetId]);

  // The agent's filter panel, per dataset: its A2UI messages and the values last set in it.
  const [filterPanel, setFilterPanel] = useState<FilterPanelState | null>(() => loadFilters(datasetId));
  // The panel is always there; it only folds. Whether it is folded is remembered.
  const [filtersOpen, setFiltersOpen] = useState(() => localStorage.getItem(FILTERS_OPEN_KEY) !== 'closed');
  const toggleFilters = (open: boolean) => {
    setFiltersOpen(open);
    localStorage.setItem(FILTERS_OPEN_KEY, open ? 'open' : 'closed');
  };
  // Bumped to rebuild the surface after its values are set from outside it.
  const [filterReset, setFilterReset] = useState(0);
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
      if (!current || JSON.stringify(model.filters) === JSON.stringify(current.model.filters)) return;
      commitFilters({ ...current, model, origins: originsAfterEdit(current, model.filters) });
    },
    [commitFilters]
  );
  const columnFacts = useMemo(
    () => ({ schema: dataset?.schema ?? [], categories: dataset ? listCategories(dataset.schema, dataset.rows) : {} }),
    [dataset]
  );
  /** The person's own filter on a column they picked, wide open, at the end of the strip. */
  const addOwnFilter = async (column: string) => {
    const filter = wideOpenFilter(column, columnFacts);
    if (!filter) return;
    const { catalogId } = await rendererCatalog();
    commitFilters(addFilter(filterPanelRef.current, filter, columnFacts, catalogId));
    toggleFilters(true);
  };
  const removeOwnFilter = async (index: number) => {
    const current = filterPanelRef.current;
    if (!current || !current.model.filters[index]) return;
    const { catalogId } = await rendererCatalog();
    commitFilters(removeFilter(current, index, columnFacts, catalogId));
  };
  const addable = addableColumns(columnFacts, filterPanel?.model.filters.map(f => f.column) ?? []);
  const filterMarks = (filterPanel?.model.filters ?? []).map((_, i) =>
    (filterPanel?.origins?.[i] ?? 'model') === 'model' ? MODEL_MARK : ''
  );

  /** Open every filter up: the full range, every value. The filters themselves stay in the panel. */
  const showAllRows = () => {
    const current = filterPanelRef.current;
    if (!current) return;
    commitFilters({ ...current, model: openUp(current.model, columnFacts) });
    setFilterReset(n => n + 1);
  };
  // The chart draws the rows that pass the filters; the spec itself is never touched by them.
  const visibleRows = useMemo(
    () => (dataset ? applyFilters(dataset.rows, filterPanel?.model, columnFacts) : []),
    [columnFacts, dataset, filterPanel?.model]
  );

  // The conversation lives in the browser, one per dataset; the agent function keeps nothing.
  const [turns, setTurns] = useState<Turn[]>(() => loadTurns(datasetId));
  const [pending, setPending] = useState<Pending | null>(null);
  // Whether the server lets this browser use the agent. Until it answers, no turn starts.
  const [access, setAccess] = useState<'checking' | 'open' | 'locked'>('checking');
  const accessRef = useRef(access);
  accessRef.current = access;
  useEffect(() => {
    void checkAccess().then(state => setAccess(state === 'required' ? 'locked' : 'open'));
    const lost = () => setAccess('locked');
    window.addEventListener(ACCESS_LOST, lost);
    return () => window.removeEventListener(ACCESS_LOST, lost);
  }, []);
  const handleUnlock = useCallback(async (code: string) => {
    const opened = (await checkAccess(code)) !== 'required';
    if (opened) setAccess('open');
    return opened;
  }, []);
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
    setAgentEditor(loadAgentEditor(datasetId));
    // An arrival still playing belongs to the dataset just left.
    window.clearTimeout(arrivalTimer.current);
    setArrival(NO_ARRIVAL);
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
      if (accessRef.current !== 'open') {
        // Every "ask the agent" button ends up here; without a code, point at where to enter one.
        document.getElementById('agent-access')?.focus();
        return;
      }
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
            filterOrigins: filterPanelRef.current?.origins,
            panel: agentEditorRef.current.groups.map(group => ({
              element: group.element,
              ...(group.title ? { title: group.title } : {}),
              rows: group.rows.map(row => (isUse(row) ? row.use : { label: row.label, path: row.path })),
            })),
            panelByApp: agentEditorRef.current.byApp,
            panelCatalog: catalog.map(c => ({
              name: c.name,
              label: String(c.field.label ?? c.name),
              // The library files each option under its element; the full editor's sections are not elements.
              ...(builtIn.includes(c) ? {} : { element: c.fieldset }),
            })),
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
          // A panel the model sent replaces the contextual editor, once each row has been checked.
          const current = agentEditorRef.current;
          let groups = current.groups;
          let byApp = current.byApp;
          if (result.proposedPanel) {
            const had = groups.flatMap(group => group.rows.map(rowName));
            const resolved = resolvePanel(result.proposedPanel, catalog, result.spec);
            if (resolved.groups.length > 0) {
              const added = resolved.groups
                .flatMap(group => group.rows)
                .filter(row => !had.includes(rowName(row)))
                .map(row => rowLabel(row, catalog));
              groups = resolved.groups;
              byApp = false;
              if (added.length > 0) result.turn.controlsAdded = added;
            }
            if (resolved.rejected.length > 0) result.turn.controlsRejected = resolved.rejected;
          } else if (groups.length > 0 && chartShape(before.spec) !== chartShape(result.spec)) {
            // The chart is a different chart now and the model left the editor alone: the app adds
            // what the new chart calls for.
            const extended = extendPanel(groups, result.spec, catalog);
            groups = extended.groups;
            byApp = byApp || extended.changed;
          }
          if (groups !== current.groups) {
            const change = describeEditorChange(current.groups, groups, catalog, result.spec);
            if (change.note) {
              result.turn.editorNote = change.note;
              announce(groups, change);
            }
          }
          if (groups !== current.groups || result.proposedSuggestions) {
            commitAgentEditor({
              groups,
              suggestions: result.proposedSuggestions ? checkSuggestions(result.proposedSuggestions) : current.suggestions,
              ...(byApp ? { byApp: true } : {}),
            });
          }
          const described = groups.map(group => ({ ...group, rows: group.rows.filter(row => !isUse(row)) }));
          const all = [...catalog, ...buildPanelControls(described, catalog)];
          dispatch({
            type: 'modelEdit',
            spec: result.spec,
            changedPaths: changedControlPaths(all, before.spec, result.spec),
            releasedPaths: result.releasedPaths ?? [],
          });
          // Only a layout the person did not ask for in words gets an undo.
          setUndo(trigger ? { turnId: result.turn.id, result: result.spec, previous: before } : null);
        }
        if (result.filterPanel) {
          commitFilters({
            ...result.filterPanel,
            origins: originsAfterAgent(filterPanelRef.current, result.filterPanel.model.filters),
          });
        }
        // An answer the person has already moved past is not worth a line in the conversation.
        if (result.turn.outcome !== 'superseded' && !quiet) commitTurns([...turnsRef.current, result.turn]);
        setPending(null);
        setHeldSpec(null);
        inFlight.current = null;
      } catch {
        // Aborted: replaced by a newer turn, or the dataset changed. Whoever aborted owns the panel now.
      }
    },
    [builtIn, catalog, commitAgentEditor, commitFilters, commitTurns, dataset, datasetId, info.file]
  );

  const handleEdit = useCallback(
    (edited: Spec) => {
      // Work out what the person changed before any default is added on top of it.
      const paths = editedControlPaths(controls, spec, edited);
      const shaped = withDefaultAggregate(spec, withMarkShape(spec, edited, dataset?.schema ?? []));
      // A Sankey's title names its stages, so it follows them until the person writes their own.
      const flow = (s: Spec) => JSON.stringify([s.mark.type, stagesOf(s), s.encoding.size]);
      const retitle =
        isSankey(shaped) && flow(spec) !== flow(shaped) && ![...editedPaths, ...paths].includes('title');
      const next = retitle ? { ...shaped, title: sankeyTitle(shaped) } : shaped;
      dispatch({ type: 'userEdit', spec: next, paths });
      const from = spec.mark.type;
      const to = next.mark.type;
      // A typed request in flight wins: its answer will be fitted to this edit when it lands.
      const chatBusy = inFlight.current !== null && !inFlight.current.auto;
      if (autoArrange && from !== to && !chatBusy && accessRef.current === 'open') {
        // Keep showing the chart from before the first switch until the arranged one is ready.
        setHeldSpec(held => held ?? spec);
        void startTurn('', { spec: next, editedPaths: union(editedPaths, paths) }, { type: 'mark_switch', from, to });
      } else if (chartShape(spec) !== chartShape(next)) {
        // No model turn follows this change, so the app adds what the new chart calls for by rule.
        // A map and a Sankey have no axes, so going into or out of one starts the sections again
        // rather than leaving the old chart's axis sections beside the new ones.
        const own = (s: Spec) => {
          const mark = (s as { mark?: unknown }).mark;
          const type = typeof mark === 'string' ? mark : (mark as { type?: string } | undefined)?.type;
          return type === 'geoshape' || type === 'sankey' ? type : '';
        };
        if (own(spec) !== own(next)) {
          commitAgentEditor({ ...agentEditorRef.current, groups: baselinePanel(next, catalog), byApp: true });
        } else {
          const extended = extendPanel(agentEditorRef.current.groups, next, catalog);
          if (extended.changed) commitAgentEditor({ ...agentEditorRef.current, groups: extended.groups, byApp: true });
        }
      }
    },
    [autoArrange, catalog, commitAgentEditor, controls, editedPaths, spec, startTurn]
  );

  // The first time a dataset opens, with nothing done to it yet, the agent picks the starting chart.
  const suggestTried = useRef(new Set<string>());
  useEffect(() => {
    if (access !== 'open' || !dataset || dataset.info.id !== datasetId || suggestTried.current.has(datasetId)) return;
    suggestTried.current.add(datasetId);
    const untouched =
      !wasSuggested(datasetId) &&
      turnsRef.current.length === 0 &&
      stateRef.current.editedPaths.length === 0 &&
      JSON.stringify(stateRef.current.spec) === JSON.stringify(info.defaultSpec);
    if (untouched) void startTurn('', { spec: stateRef.current.spec, editedPaths: [] }, { type: 'suggest' });
    else markSuggested(datasetId);
  }, [access, dataset, datasetId, info.defaultSpec, startTurn]);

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
          <button
            type="button"
            data-testid="start-over"
            disabled={pending !== null}
            title="Forget this dataset's chart, conversation and filters, and let the agent set it up again"
            onClick={() => {
              if (!window.confirm(`Start ${info.file} over? Its chart, conversation and filters will be forgotten.`)) return;
              forgetDataset(datasetId);
              window.location.reload();
            }}
            className={`flex items-center gap-1.5 ${BUTTON.reset} px-2.5 py-1 text-[12px]`}
          >
            <span aria-hidden="true">↺</span>
            Start over
          </button>
          <div className="font-mono text-[12px] text-bar-muted" data-testid="row-count">
            {ready
              ? `${visibleRows.length === dataset.rows.length ? '' : `${visibleRows.length} of `}${dataset.rows.length} rows · ${dataset.schema.length} columns`
              : 'loading…'}
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[280px] flex-none flex-col border-r border-border bg-card">
            <PanelHeader icon="controls" title="Chart editor" />
            <div role="tablist" aria-label="Chart editor" className="flex flex-none border-b border-border text-[12px]">
              {(
                [
                  ['agent', 'Contextual editor', 'A short editor the agent builds for the chart you are looking at'],
                  ['full', 'Full editor', 'Every chart option'],
                ] as const
              ).map(([tab, label, title]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  id={`editor-tab-${tab}`}
                  aria-selected={editorTab === tab}
                  aria-controls="editor-panel"
                  title={title}
                  onClick={() => chooseEditorTab(tab)}
                  className={`flex-1 cursor-pointer border-b-2 px-2 py-2 font-medium outline-none focus-visible:bg-muted ${
                    editorTab === tab
                      ? 'border-[var(--primary)] text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative flex min-h-0 flex-1 flex-col">
            {pending !== null && (
              // The agent may be about to change these controls, so they wait with the chart.
              <div
                role="status"
                data-testid="editor-busy"
                className="absolute inset-0 z-10 flex cursor-progress items-start justify-center bg-card/70 pt-16 text-[12px] text-muted-foreground"
              >
                {/* Said where the person just clicked, and pointing to where the answer will appear. */}
                <span className="flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-violet-900 shadow-sm">
                  <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
                  The agent is on it
                  <span aria-hidden="true" className="agent-nudge text-violet-500">→</span>
                </span>
              </div>
            )}
            {/* `relative` keeps the selects' hidden native inputs inside this scroll area. */}
            <div
              id="editor-panel"
              role="tabpanel"
              aria-labelledby={`editor-tab-${editorTab}`}
              inert={pending !== null}
              className="relative min-h-0 flex-1 overflow-y-auto"
            >
              {ready && (
                <ModelChangedContext.Provider value={modelChanged}>
                  <RemoveControlContext.Provider value={removeAgentRow}>
                    {editorTab === 'full' ? (
                      <div className="studio-controls px-3 pb-3">
                        <FormEditor<Spec>
                          key={`full:${datasetId}`}
                          editorMetadata={declaration}
                          initialData={spec}
                          data={spec}
                          onChange={handleEdit}
                          dataSourceStates={dataSources}
                          componentRegistry={studioRegistry}
                          contextParams={spec as ParamsMap}
                        />
                      </div>
                    ) : (
                      <div data-testid="agent-editor">
                        {allAgentControls.length > 0 ? (
                          <div className="studio-controls px-3 pb-1">
                            {agentEditor.byApp && (
                              <div className="-mx-3 flex items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground" data-testid="by-app">
                                <span className="min-w-0 flex-1">Built by rule for this chart.</span>
                                <button
                                  type="button"
                                  disabled={pending !== null}
                                  onClick={() => handleSend(TAILOR_REQUEST)}
                                  className={`flex-none ${BUTTON.agent}`}
                                >
                                  Ask the agent
                                </button>
                              </div>
                            )}
                            <SectionContext.Provider value={sectionActions}>
                            <ArrivalContext.Provider value={arrival}>
                            <FormEditor<Spec>
                              // The declaration is read once per mount, so changed rows or titles make a new editor.
                              key={`agent:${datasetId}:${agentControls.map(c => `${c.fieldset}/${c.name}`).join()}:${agentTitles}:${JSON.stringify(moreOpen)}`}
                              editorMetadata={agentDeclaration}
                              initialData={spec}
                              data={spec}
                              onChange={handleEdit}
                              dataSourceStates={dataSources}
                              componentRegistry={studioRegistry}
                              contextParams={spec as ParamsMap}
                            />
                            </ArrivalContext.Provider>
                            </SectionContext.Provider>
                          </div>
                        ) : (
                          <div className="flex flex-col items-start gap-2.5 px-4 py-4 text-[12px] leading-relaxed text-muted-foreground">
                            <div>
                              This editor starts empty. The agent builds it for the chart you are looking at, one
                              section per part of the chart, and reshapes it as the chart changes.
                            </div>
                            <button
                              type="button"
                              disabled={pending !== null}
                              onClick={() => handleSend(TAILOR_REQUEST)}
                              className={`${BUTTON.agent}`}
                            >
                              Ask the agent to set it up
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </RemoveControlContext.Provider>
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
                  className={`${BUTTON.plain}`}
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
                className={`${BUTTON.reset}`}
              >
                Reset chart
              </button>
              <button
                type="button"
                onClick={handleFix}
                disabled={!ready || pending !== null}
                title="Ask the agent to find and correct what is wrong with this chart"
                className={`${BUTTON.agent}`}
              >
                Fix this chart
              </button>
              <button
                type="button"
                aria-expanded={showSpec}
                aria-controls="spec-panel"
                onClick={() => setShowSpec(open => !open)}
                className={`${BUTTON.plain}`}
              >
                {showSpec ? 'Hide spec' : 'Show spec'}
              </button>
            </div>
            {loadError && (
              <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                {loadError}
              </div>
            )}
            {ready && (
              <section
                aria-label="Filters"
                className="flex-none overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(11,34,56,0.04)]"
                data-testid="filters"
              >
                <div className="flex items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    aria-expanded={filtersOpen}
                    aria-controls="filter-strip"
                    onClick={() => toggleFilters(!filtersOpen)}
                    className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-strong"
                  >
                    <span aria-hidden="true" className="w-2.5">{filtersOpen ? '▾' : '▸'}</span>
                    Filters
                  </button>
                  <span className="font-mono text-[11px] text-muted-foreground" data-testid="filter-count">
                    {!filterPanel
                      ? 'none yet'
                      : visibleRows.length === dataset.rows.length
                        ? `all ${dataset.rows.length} rows`
                        : `${visibleRows.length} of ${dataset.rows.length} rows`}
                  </span>
                  <span className="ml-auto" />
                  {addable.length > 0 && (
                    <select
                      aria-label="Add a filter"
                      title="Add a filter on a column you choose"
                      data-testid="add-filter"
                      value=""
                      onChange={event => void addOwnFilter(event.target.value)}
                      className="w-[92px] cursor-pointer appearance-none rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
                    >
                      <option value="">＋ Add filter</option>
                      {addable.map(name => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                  {filterPanel && visibleRows.length !== dataset.rows.length && (
                    <button
                      type="button"
                      onClick={showAllRows}
                      title="Open every filter up again. The filters stay."
                      className={`${BUTTON.plain}`}
                    >
                      Show all rows
                    </button>
                  )}
                </div>
                {/* Hidden, not unmounted, when collapsed: the surface and its values stay as they are. */}
                <div id="filter-strip" hidden={!filtersOpen}>
                  {filterPanel ? (
                    <Suspense fallback={<div className="px-3 py-2.5 text-[12px] text-muted-foreground">Loading filters…</div>}>
                      {/* Keyed by its messages: a new panel from the agent starts a new surface. */}
                      <FilterPanel
                        key={`${filterReset}:${JSON.stringify(filterPanel.messages)}`}
                        panel={filterPanel}
                        histograms={filterHistograms(filterPanel.model, dataset.schema, dataset.rows)}
                        marks={filterMarks}
                        onChange={handleFilterEdit}
                        onRemove={index => void removeOwnFilter(index)}
                      />
                    </Suspense>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2.5 text-[12px] text-muted-foreground">
                      No filters for this dataset yet.
                      <button
                        type="button"
                        disabled={pending !== null}
                        onClick={() => handleSend('Add filters for exploring this dataset.')}
                        className={`${BUTTON.agent}`}
                      >
                        Ask the agent for filters
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}
            {ready && <ChartView spec={heldSpec ?? spec} rows={visibleRows} schema={dataset.schema} fit={fitChart} onScrollsChange={setChartScrolls} busy={pending ? (pending.auto ? pending.text : 'Working on your request…') : null} />}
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
            locked={access === 'locked'}
            onUnlock={handleUnlock}
            undoableTurnId={undoableTurnId}
            suggestions={ready ? agentEditor.suggestions : []}
            onSend={handleSend}
            onNewChat={handleNewChat}
            onUndo={handleUndo}
          />
        </div>
      </div>
    </div>
  );
}
