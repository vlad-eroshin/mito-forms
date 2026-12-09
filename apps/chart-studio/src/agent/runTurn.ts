import type { ColumnSchema, Row } from '../data/schema';
import type { Spec } from '../spec/spec';
import { logFailure } from './failureLog';
import { AGENT_ENDPOINT, type AgentError, type AgentRequest, type AgentResponse } from './protocol';
import { summarizeTurns, type Turn } from './turnLog';
import { validateSpec, type ValidationResult } from './validate';

export type TurnContext = {
  datasetId: string;
  datasetFile: string;
  schema: ColumnSchema[];
  rows: Row[];
  spec: Spec;
  editedPaths: string[];
  turns: Turn[];
};

export type TurnResult = { turn: Turn; spec?: Spec };

class RequestFailed extends Error {}

async function ask(request: AgentRequest, signal: AbortSignal): Promise<AgentResponse> {
  let response: Response;
  try {
    response = await fetch(AGENT_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new RequestFailed('Could not reach the agent function.');
  }
  const body = (await response.json().catch(() => null)) as AgentResponse | AgentError | null;
  if (!body) throw new RequestFailed(`The agent function returned ${response.status} with no readable body.`);
  if ('error' in body) throw new RequestFailed(body.error.message);
  return body;
}

/**
 * One user message, start to finish: ask the model, validate what it proposes, give it a single
 * chance to repair a rejected spec, and report the result. The chart only changes when a spec has
 * passed every check; a spec that fails twice leaves the chart exactly as it was.
 */
export async function runTurn(message: string, context: TurnContext, signal: AbortSignal): Promise<TurnResult> {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const request: AgentRequest = {
    datasetId: context.datasetId,
    datasetFile: context.datasetFile,
    rowCount: context.rows.length,
    schema: context.schema,
    spec: context.spec,
    editedPaths: context.editedPaths,
    turns: summarizeTurns(context.turns),
    message,
  };

  try {
    const first = await ask(request, signal);
    if (!first.setChart) {
      return { turn: { id, user: message, assistant: first.text, outcome: 'answered', model: first.model } };
    }

    const firstCheck = await validateSpec(first.setChart.spec, context.schema, context.rows);
    if (firstCheck.ok) {
      return {
        spec: firstCheck.spec,
        turn: {
          id,
          user: message,
          assistant: first.text,
          outcome: 'chart_updated',
          overrides: first.setChart.overrides,
          model: first.model,
        },
      };
    }

    logFailure({
      kind: 'spec_rejected',
      datasetId: context.datasetId,
      model: first.model,
      message,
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

    if (secondCheck.ok) {
      return {
        spec: secondCheck.spec,
        turn: {
          id,
          user: message,
          assistant: second.text || first.text,
          outcome: 'chart_repaired',
          errors: firstCheck.errors,
          overrides: second.setChart?.overrides,
          model: second.model,
        },
      };
    }

    logFailure({
      kind: 'repair_failed',
      datasetId: context.datasetId,
      model: second.model,
      message,
      errors: secondCheck.errors,
      rejectedSpec: second.setChart?.spec,
    });
    return {
      turn: {
        id,
        user: message,
        assistant: second.text || first.text,
        outcome: 'chart_rejected',
        errors: secondCheck.errors,
        model: second.model,
      },
    };
  } catch (error) {
    if (signal.aborted) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    // A missing key is a setup step, not something the model got wrong.
    if (!(error instanceof RequestFailed) || !/API key/i.test(reason)) {
      logFailure({ kind: 'request_failed', datasetId: context.datasetId, message, errors: [reason] });
    }
    return { turn: { id, user: message, assistant: '', outcome: 'failed', errors: [reason] } };
  }
}
