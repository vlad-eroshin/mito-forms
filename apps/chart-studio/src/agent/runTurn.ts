import { ACCESS_LOST, accessHeaders, forgetCode } from './access';
import type { ColumnSchema, Row } from '../data/schema';
import type { Spec } from '../spec/spec';
import { enforceHandEdits } from './enforce';
import { logFailure } from './failureLog';
import {
  AGENT_ENDPOINT,
  type AgentError,
  type AgentRequest,
  type AgentResponse,
  type Trigger,
  type SetChartCall,
} from './protocol';
import { summarizeTurns, type Turn } from './turnLog';
import { listCategories, type FilterModel, type FilterPanelState } from '../filters/filters';
import { rendererCatalog } from '../a2ui/catalogInfo';
import type { FilterCheck } from '../a2ui/filterSurface';
import { validateSpec, type ValidationResult } from './validate';

export type TurnContext = {
  /** What the person typed. Empty when a control started the turn. */
  message: string;
  datasetId: string;
  datasetFile: string;
  schema: ColumnSchema[];
  rows: Row[];
  spec: Spec;
  editedPaths: string[];
  turns: Turn[];
  /** Set when a control started the turn. */
  trigger?: Trigger;
  /** The filter panel's data model, when one is showing. */
  filters?: FilterModel;
  filterOrigins?: ('model' | 'user')[];
  /** The contextual editor as it stands, and the full editor's controls it can draw on. */
  panel?: AgentRequest['panel'];
  panelCatalog?: AgentRequest['panelCatalog'];
  panelByApp?: boolean;
  /**
   * The chart as it is right now. A turn takes seconds and the person can keep editing meanwhile,
   * so hand edits are enforced against this, not against what was sent.
   */
  latest: () => { spec: Spec; editedPaths: string[] };
};

export type TurnResult = {
  turn: Turn;
  spec?: Spec;
  /** Hand-edited paths whose values are now the model's, so they stop counting as hand edits. */
  releasedPaths?: string[];
  /** The contextual editor the model sent, still unchecked; absent when it sent none. */
  proposedPanel?: unknown[];
  proposedSuggestions?: unknown[];
  /** A filter panel that passed every check, to show in place of any earlier one. */
  filterPanel?: FilterPanelState;
};

class RequestFailed extends Error {}

/** How a turn is named in the failure log. */
function describeTrigger(context: TurnContext): string {
  if (!context.trigger) return context.message;
  if (context.trigger.type === 'suggest') return 'suggest a starting chart';
  return context.trigger.type === 'fix'
    ? 'fix this chart'
    : `mark switch ${context.trigger.from} -> ${context.trigger.to}`;
}

async function ask(request: AgentRequest, signal: AbortSignal): Promise<AgentResponse> {
  let response: Response;
  try {
    response = await fetch(AGENT_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...accessHeaders() },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new RequestFailed('Could not reach the agent function.');
  }
  const body = (await response.json().catch(() => null)) as AgentResponse | AgentError | null;
  if (!body) throw new RequestFailed(`The agent function returned ${response.status} with no readable body.`);
  if ('error' in body) {
    if (body.error.kind === 'access_required') {
      // The code was accepted earlier and is not any more: forget it and let the page ask again.
      forgetCode();
      window.dispatchEvent(new Event(ACCESS_LOST));
    }
    throw new RequestFailed(body.error.message);
  }
  return body;
}

/**
 * Fit a validated proposal to the chart as it is now: put back hand edits the model changed without
 * saying so, and drop the proposal altogether if it answers a mark switch the person has moved on from.
 */
async function reconcile(
  proposed: Spec,
  call: SetChartCall,
  context: TurnContext,
  model: string
): Promise<{ superseded: true } | { superseded: false; spec: Spec; turn: Partial<Turn>; released: string[] }> {
  const latest = context.latest();
  if (context.trigger && latest.spec !== context.spec) return { superseded: true };

  const locked = context.trigger?.type === 'mark_switch' ? ['mark.type'] : [];
  const enforced = enforceHandEdits(latest.spec, proposed, latest.editedPaths, call.overrides, locked);
  const released = enforced.overridden.map(override => override.path);
  const turn: Partial<Turn> = { overrides: enforced.overridden };
  if (enforced.restored.length === 0) return { superseded: false, spec: proposed, turn, released };

  logFailure({
    kind: 'undeclared_override',
    datasetId: context.datasetId,
    model,
    message: describeTrigger(context),
    errors: enforced.restored.map(path => `Changed ${path} without listing it in overrides.`),
    rejectedSpec: proposed,
  });

  // Putting values back changes the spec, so it has to pass the checks again. If the model's
  // layout only works with its own values, keep its spec and say plainly what it took over.
  const recheck = await validateSpec(enforced.spec, context.schema, context.rows);
  if (recheck.ok) return { superseded: false, spec: recheck.spec, turn: { ...turn, restored: enforced.restored }, released };
  const locksHeld = locked.every(path => !enforced.restored.includes(path));
  if (!locksHeld) {
    // The mark the person chose cannot be given up; without it the proposal is not usable.
    return {
      superseded: false,
      spec: latest.spec,
      turn: { outcome: 'chart_rejected', errors: ['The proposal changed the mark you chose and does not work without that change.'] },
      released: [],
    };
  }
  return {
    superseded: false,
    spec: proposed,
    turn: { ...turn, forced: enforced.restored },
    released: [...released, ...enforced.restored],
  };
}

/**
 * One turn, start to finish: ask the model, validate what it proposes, give it a single chance to
 * repair a rejected spec, hold the result to the person's hand edits, and report. The chart only
 * changes when a spec has passed every check; a spec that fails twice leaves it exactly as it was.
 */
export async function runTurn(context: TurnContext, signal: AbortSignal): Promise<TurnResult> {
  const { message } = context;
  const logged = describeTrigger(context);
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const base: Pick<Turn, 'id' | 'user' | 'auto'> = {
    id,
    user: message,
    auto:
      context.trigger &&
      (context.trigger.type === 'fix'
        ? { kind: 'fix' }
        : context.trigger.type === 'suggest'
          ? { kind: 'suggest' }
          : { kind: 'mark_switch', from: context.trigger.from, to: context.trigger.to }),
  };
  const request: AgentRequest = {
    datasetId: context.datasetId,
    datasetFile: context.datasetFile,
    rowCount: context.rows.length,
    schema: context.schema,
    spec: context.spec,
    editedPaths: context.editedPaths,
    turns: summarizeTurns(context.turns),
    message,
    trigger: context.trigger,
    panel: context.panel,
    panelCatalog: context.panelCatalog,
    panelByApp: context.panelByApp,
  };

  const finish = async (
    proposed: Spec,
    call: SetChartCall,
    reply: AgentResponse,
    outcome: 'chart_updated' | 'chart_repaired',
    errors?: string[]
  ): Promise<TurnResult> => {
    const result = await reconcile(proposed, call, context, reply.model);
    if (result.superseded) {
      return { turn: { ...base, assistant: '', outcome: 'superseded', model: reply.model } };
    }
    const turn: Turn = { ...base, assistant: reply.text, outcome, errors, model: reply.model, ...result.turn };
    return turn.outcome === 'chart_rejected'
      ? { turn }
      : { turn, spec: result.spec, releasedPaths: result.released, proposedPanel: call.panel, proposedSuggestions: call.suggestions };
  };

  /** The filter half of a turn: check the panel, give the model one repair, and report. */
  const settleFilters = async (first: AgentResponse): Promise<Pick<TurnResult, 'filterPanel'> & Partial<Turn>> => {
    if (!first.setFilters) return {};
    // The renderer is loaded only now, the first time a panel has to be checked.
    const { checkFilterMessages } = await import('../a2ui/filterSurface');
    const firstCheck = checkFilterMessages(first.setFilters.messages, context.schema);
    if (firstCheck.ok) {
      return { filters: 'shown', filterPanel: { messages: first.setFilters.messages, model: firstCheck.model } };
    }
    logFailure({
      kind: 'filters_rejected',
      datasetId: context.datasetId,
      model: first.model,
      message: logged,
      errors: firstCheck.errors,
      rejectedSpec: first.setFilters.messages,
    });
    const second = await ask(
      { ...request, filterRepair: { rejectedMessages: first.setFilters.messages, errors: firstCheck.errors } },
      signal
    );
    const secondCheck: FilterCheck = second.setFilters
      ? checkFilterMessages(second.setFilters.messages, context.schema)
      : { ok: false, errors: ['The model did not call set_filters on the retry.'] };
    if (secondCheck.ok && second.setFilters) {
      return {
        filters: 'repaired',
        filterErrors: firstCheck.errors,
        filterPanel: { messages: second.setFilters.messages, model: secondCheck.model },
      };
    }
    const errors = secondCheck.ok ? [] : secondCheck.errors;
    logFailure({
      kind: 'filter_repair_failed',
      datasetId: context.datasetId,
      model: second.model,
      message: logged,
      errors,
      rejectedSpec: second.setFilters?.messages,
    });
    return { filters: 'rejected', filterErrors: errors };
  };

  const chartTurn = async (first: AgentResponse): Promise<TurnResult> => {
    if (!first.setChart) {
      return { turn: { ...base, assistant: first.text, outcome: 'answered', model: first.model } };
    }

    const firstCheck = await validateSpec(first.setChart.spec, context.schema, context.rows);
    if (firstCheck.ok) return finish(firstCheck.spec, first.setChart, first, 'chart_updated');

    logFailure({
      kind: 'spec_rejected',
      datasetId: context.datasetId,
      model: first.model,
      message: logged,
      errors: firstCheck.errors,
      rejectedSpec: first.setChart.spec,
    });

    const second = await ask(
      { ...request, repair: { rejectedSpec: first.setChart.spec, errors: firstCheck.errors } },
      signal
    );
    const secondCheck: ValidationResult = second.setChart
      ? await validateSpec(second.setChart.spec, context.schema, context.rows)
      : { ok: false, errors: ['The model did not call set_chart on the retry.'] };

    if (secondCheck.ok && second.setChart) {
      return finish(
        secondCheck.spec,
        // A repair that says nothing about the contextual editor keeps what was proposed the first time.
        {
          ...second.setChart,
          panel: second.setChart.panel ?? first.setChart.panel,
          suggestions: second.setChart.suggestions ?? first.setChart.suggestions,
        },
        { ...second, text: second.text || first.text },
        'chart_repaired',
        firstCheck.errors
      );
    }

    const errors = secondCheck.ok ? [] : secondCheck.errors;
    logFailure({
      kind: 'repair_failed',
      datasetId: context.datasetId,
      model: second.model,
      message: logged,
      errors,
      rejectedSpec: second.setChart?.spec,
    });
    return {
      turn: { ...base, assistant: second.text || first.text, outcome: 'chart_rejected', errors, model: second.model },
    };
  };

  try {
    const catalog = await rendererCatalog().catch(() => undefined);
    if (catalog) {
      request.catalog = catalog;
      request.categories = listCategories(context.schema, context.rows);
      request.filters = context.filters;
      request.filterOrigins = context.filters?.filters.map((_, i) => context.filterOrigins?.[i] ?? 'model');
    }
    const first = await ask(request, signal);
    const result = await chartTurn(first);
    if (result.turn.outcome === 'superseded') return result;
    const { filterPanel, ...filterNotes } = await settleFilters(first);
    return { ...result, turn: { ...result.turn, ...filterNotes }, filterPanel };
  } catch (error) {
    if (signal.aborted) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    // A missing key is a setup step, not something the model got wrong.
    if (!(error instanceof RequestFailed) || !/API key/i.test(reason)) {
      logFailure({ kind: 'request_failed', datasetId: context.datasetId, message: logged, errors: [reason] });
    }
    return { turn: { ...base, assistant: '', outcome: 'failed', errors: [reason] } };
  }
}
