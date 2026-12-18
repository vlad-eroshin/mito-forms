import type { ColumnSchema } from '../data/schema';
import type { Spec } from '../spec/spec';

/**
 * The wire format between the browser and the agent function.
 *
 * The function is stateless: every request carries everything a turn needs. The browser owns the
 * history and sends a condensed log of earlier turns, never earlier specs. Only the current spec
 * travels, so a long conversation does not grow the request.
 */

/** One finished exchange, as remembered for later turns. */
export type TurnSummary = {
  user: string;
  /** What the assistant said. */
  assistant: string;
  /** Whether the turn changed the chart, and how the runtime described the change. */
  chart?: string;
};

/** Why the browser turned down a `set_chart` call. Sent back so the model can repair it once. */
export type RepairRequest = {
  rejectedSpec: unknown;
  errors: string[];
};

/** Why the browser turned down a `set_filters` call. Sent back so the model can repair it once. */
export type FilterRepairRequest = {
  rejectedMessages: unknown;
  errors: string[];
};

/**
 * What the browser can render, in A2UI's terms: the catalog it supports, as prompt text. Sent by
 * the renderer, as A2UI has a renderer advertise its catalogs, so the function needs no copy.
 */
export type RendererCatalog = { catalogId: string; prompt: string };

/** The person switched the mark in the controls; the model is asked to rearrange the chart to suit. */
export type MarkSwitch = { type: 'mark_switch'; from: string; to: string };

/** The person pressed "Fix this chart": the model is asked to find and correct what is wrong with it. */
export type FixRequest = { type: 'fix' };

/** A dataset was opened for the first time: the model is asked for the best chart to start from. */
export type SuggestRequest = { type: 'suggest' };

/** A turn started by a control instead of a typed message. */
export type Trigger = MarkSwitch | FixRequest | SuggestRequest;

export type AgentRequest = {
  datasetId: string;
  datasetFile: string;
  rowCount: number;
  schema: ColumnSchema[];
  spec: Spec;
  /** Spec paths the user set by hand. */
  editedPaths: string[];
  turns: TurnSummary[];
  message: string;
  /** Set when the turn was started by a control instead of a typed message. */
  trigger?: Trigger;
  repair?: RepairRequest;
  /** Present when the browser can show a filter panel. Without it the model is not offered one. */
  catalog?: RendererCatalog;
  /** Every value of each low-cardinality category column, for filter choices. */
  categories?: Record<string, string[]>;
  /** The filter panel's data model as it stands, when a panel is showing. */
  filters?: unknown;
  /** Who last set each filter in `filters`, by position: the model, or the person (added or adjusted by hand). */
  filterOrigins?: ('model' | 'user')[];
  filterRepair?: FilterRepairRequest;
  /** The contextual editor as it stands: its sections, each row a control name or a described control. */
  panel?: { element: string; title?: string; rows: (string | { label: string; path: string })[] }[];
  /** True when the app built that editor by rule and the model has not yet authored one for this chart. */
  panelByApp?: boolean;
  /** Every control the model may put in its editor by name; `element` is where a library option belongs. */
  panelCatalog?: { name: string; label: string; element?: string }[];
};

/** A declared change to something the user edited by hand. */
export type Override = { path: string; reason: string };

export type SetChartCall = {
  spec: unknown;
  overrides: Override[];
  /** The whole contextual editor for this chart, unchecked. See `PanelGroup`. */
  panel?: unknown[];
  /** Charts worth looking at next, unchecked. See `Suggestion`. */
  suggestions?: unknown[];
};

/** A filter panel, as A2UI v1.0 messages for one surface. */
export type SetFiltersCall = { messages: unknown[] };

export type AgentResponse = {
  text: string;
  setChart?: SetChartCall;
  setFilters?: SetFiltersCall;
  model: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
};

export type AgentErrorKind = 'access_required' | 'no_credentials' | 'refusal' | 'truncated' | 'rate_limited' | 'api_error' | 'bad_request';

export type AgentError = { error: { kind: AgentErrorKind; message: string } };

/** What a GET to the agent endpoint reports: no gate, a code that opens it, or a code still needed. */
export type AccessState = 'open' | 'granted' | 'required';
/** The request header that carries the access code. */
export const ACCESS_HEADER = 'x-access-code';

export const AGENT_ENDPOINT = '/api/agent';
export const FAILURE_LOG_ENDPOINT = '/api/failure-log';
