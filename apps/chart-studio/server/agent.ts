import Anthropic from '@anthropic-ai/sdk';
import type { AccessState, AgentError, AgentErrorKind, AgentRequest, AgentResponse, Override } from '../src/agent/protocol';
import { fakeModel } from './fakeModel.js';
import { buildMessages, buildSystemPrompt, SET_CHART_TOOL, SET_FILTERS_TOOL } from './prompt.js';

export type AgentEnv = {
  ANTHROPIC_API_KEY?: string;
  /** Model id, or "fake" for the offline stand-in. */
  CHART_STUDIO_MODEL?: string;
  /** Comma-separated codes, any one of which opens the agent. Unset or empty leaves it open to all. */
  CHART_STUDIO_ACCESS_CODES?: string;
};

// The same name as ACCESS_HEADER in the protocol, which this file may only import types from.
const ACCESS_HEADER = 'x-access-code';

/** Compare without stopping at the first difference, so timing says nothing about a near miss. */
function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let at = 0; at < a.length; at++) diff |= a.charCodeAt(at) ^ b.charCodeAt(at % (b.length || 1));
  return diff === 0;
}

/** Whether this request may use the model: the gate is off, or the request carries one of the codes. */
function accessOf(request: Request, env: AgentEnv): AccessState {
  const codes = (env.CHART_STUDIO_ACCESS_CODES ?? '')
    .split(',')
    .map(code => code.trim())
    .filter(Boolean);
  if (codes.length === 0) return 'open';
  const given = (request.headers.get(ACCESS_HEADER) ?? '').trim();
  // Every code is compared, whichever matches.
  const matched = codes.map(code => sameText(given, code)).some(Boolean);
  return given !== '' && matched ? 'granted' : 'required';
}

const DEFAULT_MODEL = 'claude-opus-5-5';

/**
 * The agent function. A plain `Request -> Response` handler with no state of its own, so it runs
 * unchanged as Vite middleware in development and on any serverless host later. It owns the
 * prompt, the tool schema, the model choice and the API key; none of them reach the browser.
 */
export async function handleAgentRequest(request: Request, env: AgentEnv): Promise<Response> {
  const access = accessOf(request, env);
  // A GET only reports whether the caller may use the agent, so the page can ask for a code up front.
  if (request.method === 'GET') return json({ access });
  if (request.method !== 'POST') return fail('bad_request', 'Use POST.', 405);
  // Checked before anything else, so a caller without a code never reaches the model or the key.
  if (access === 'required') return fail('access_required', 'The agent needs an access code.', 401);

  let body: AgentRequest;
  try {
    body = (await request.json()) as AgentRequest;
  } catch {
    return fail('bad_request', 'The request body is not JSON.', 400);
  }
  if (!body || typeof body.message !== 'string' || !Array.isArray(body.schema) || !body.spec) {
    return fail('bad_request', 'The request is missing message, schema or spec.', 400);
  }

  const model = env.CHART_STUDIO_MODEL || DEFAULT_MODEL;
  if (model === 'fake') return json(fakeModel(body));

  if (!env.ANTHROPIC_API_KEY) {
    return fail(
      'no_credentials',
      'No API key. Add ANTHROPIC_API_KEY to apps/chart-studio/.env.local and restart the dev server.',
      503
    );
  }

  try {
    return json(await callModel(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), model, body));
  } catch (error) {
    if (error instanceof AgentFailure) return fail(error.kind, error.message, 502);
    if (error instanceof Anthropic.AuthenticationError) {
      return fail('no_credentials', 'The API key was rejected. Check ANTHROPIC_API_KEY in .env.local.', 503);
    }
    if (error instanceof Anthropic.RateLimitError) {
      return fail('rate_limited', 'The model is rate limited right now. Try again in a moment.', 429);
    }
    if (error instanceof Anthropic.APIError) {
      return fail('api_error', `The model API returned ${error.status ?? 'an error'}: ${error.message}`, 502);
    }
    return fail('api_error', error instanceof Error ? error.message : String(error), 500);
  }
}

class AgentFailure extends Error {
  constructor(
    readonly kind: AgentErrorKind,
    message: string
  ) {
    super(message);
  }
}

/** The one place that talks to the model. */
async function callModel(client: Anthropic, model: string, body: AgentRequest): Promise<AgentResponse> {
  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    // Thinking is adaptive by default on current models; effort is the depth control.
    output_config: { effort: 'medium' },
    // If the model declines for policy reasons, let the API retry on its default fallback.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: buildSystemPrompt(body), cache_control: { type: 'ephemeral' } }],
    // The filter panel is offered only to a browser that said it can render one.
    tools: body.catalog ? [SET_CHART_TOOL, SET_FILTERS_TOOL] : [SET_CHART_TOOL],
    messages: buildMessages(body),
  });

  if (response.stop_reason === 'refusal') {
    throw new AgentFailure('refusal', 'The model declined this request.');
  }
  if (response.stop_reason === 'max_tokens') {
    throw new AgentFailure('truncated', 'The model ran out of room before finishing its answer.');
  }

  let text = '';
  let summary = '';
  let setChart: AgentResponse['setChart'];
  let setFilters: AgentResponse['setFilters'];
  let filterSummary = '';
  for (const block of response.content) {
    if (block.type === 'text') text += block.text;
    // Only the first call counts: the chart has one spec.
    if (block.type === 'tool_use' && block.name === SET_CHART_TOOL.name && !setChart) {
      const input = block.input as { spec?: unknown; summary?: unknown; overrides?: unknown; panel?: unknown; suggestions?: unknown };
      setChart = {
        spec: input.spec,
        overrides: readOverrides(input.overrides),
        ...(Array.isArray(input.panel) ? { panel: input.panel } : {}),
        ...(Array.isArray(input.suggestions) ? { suggestions: input.suggestions } : {}),
      };
      if (typeof input.summary === 'string') summary = input.summary;
    }
    if (block.type === 'tool_use' && block.name === SET_FILTERS_TOOL.name && !setFilters) {
      const input = block.input as { messages?: unknown; summary?: unknown };
      setFilters = { messages: Array.isArray(input.messages) ? input.messages : [] };
      if (typeof input.summary === 'string') filterSummary = input.summary;
    }
  }

  return {
    // With a chart change, the tool's summary is the reply; text alongside a tool call is rare.
    text: ([summary, filterSummary].filter(Boolean).join(' ') || text).trim(),
    setChart,
    setFilters,
    model: response.model,
    usage: {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    },
  };
}

/** The tool is not strict (a spec is free-form), so the shape of `overrides` is checked here. */
function readOverrides(value: unknown): Override[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item =>
    item && typeof item.path === 'string'
      ? [{ path: item.path, reason: typeof item.reason === 'string' ? item.reason : '' }]
      : []
  );
}

const json = (body: AgentResponse | AgentError | { access: AccessState }, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fail = (kind: AgentErrorKind, message: string, status: number) =>
  json({ error: { kind, message } }, status);
