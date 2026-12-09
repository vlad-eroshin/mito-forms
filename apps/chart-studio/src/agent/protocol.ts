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
};

/** A declared change to something the user edited by hand. */
export type Override = { path: string; reason: string };

export type SetChartCall = { spec: unknown; overrides: Override[] };

export type AgentResponse = {
  text: string;
  setChart?: SetChartCall;
  model: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
};

export type AgentErrorKind = 'no_credentials' | 'refusal' | 'truncated' | 'rate_limited' | 'api_error' | 'bad_request';

export type AgentError = { error: { kind: AgentErrorKind; message: string } };

export const AGENT_ENDPOINT = '/api/agent';
export const FAILURE_LOG_ENDPOINT = '/api/failure-log';
