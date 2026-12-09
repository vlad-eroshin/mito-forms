import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRequest } from '../src/agent/protocol';

export const SET_CHART_TOOL: Anthropic.Beta.BetaTool = {
  name: 'set_chart',
  description:
    'Replace the chart with a new Vega-Lite spec. Call this whenever the user asks for anything that ' +
    'changes what the chart shows or how it looks. Send the complete spec every time, not a patch: ' +
    'start from the current spec you were given and change only what the request needs. The app ' +
    'validates the spec and renders it; if it is rejected you get the errors back once to repair it.',
  input_schema: {
    type: 'object',
    properties: {
      spec: {
        type: 'object',
        description:
          'A complete single-view Vega-Lite v5 spec: `mark` in object form ({"type": "bar"}), ' +
          '`encoding`, and optionally `title`, `transform` and `config`. Leave out `$schema`, `data`, ' +
          '`width` and `height`; the app supplies them.',
      },
      summary: {
        type: 'string',
        description:
          'One or two plain sentences telling the person what you changed, shown next to the chart. ' +
          'If you could not do exactly what they asked (for example the data is yearly and they asked ' +
          'for monthly), say what you did instead.',
      },
      overrides: {
        type: 'array',
        description:
          'Every path from the "edited by hand" list whose value this spec changes or removes, each ' +
          'with a short reason the user will see. Leave empty when you kept all of them.',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'A path from the edited list, e.g. "mark.opacity".' },
            reason: { type: 'string', description: 'One short sentence, written for the user.' },
          },
          required: ['path', 'reason'],
        },
      },
    },
    required: ['spec', 'summary'],
  },
};

const TYPE_NOTE = {
  quantitative: 'number',
  nominal: 'category',
  ordinal: 'ordered category',
  temporal: 'date',
} as const;

function describeColumn(column: AgentRequest['schema'][number]): string {
  const parts = [`type ${column.type} (${TYPE_NOTE[column.type]})`, `${column.cardinality} distinct`];
  if (column.min !== undefined && column.max !== undefined) parts.push(`range ${column.min} to ${column.max}`);
  if (column.nullCount > 0) parts.push(`${column.nullCount} missing`);
  parts.push(`e.g. ${column.samples.map(s => JSON.stringify(s)).join(', ')}`);
  return `- ${JSON.stringify(column.name)}: ${parts.join('; ')}`;
}

/**
 * The stable part of the prompt: how the app works and what the dataset looks like. It is the same
 * for every turn on a dataset, so it is cached; nothing that changes per turn belongs here.
 */
export function buildSystemPrompt(request: AgentRequest): string {
  return `You are the charting assistant inside Chart Studio, a tool where a person explores one dataset through one chart. You and the person edit the same chart: you by calling set_chart with a Vega-Lite spec, they through a panel of controls (mark type, fields, aggregation, scales, colours) that the app derives from that spec. The spec is the single source of truth, so whatever you put in it shows up in their controls, and whatever they change shows up in the spec you are given next turn.

How to work:
- When the request changes the chart, call set_chart; its summary field is what the person reads, so nothing else needs saying. When it is a question about the data or the chart, just answer; you do not have to call the tool.
- Your words appear in a narrow side panel that renders Markdown. Keep answers short; use bold for column names and a brief list when you are offering options, and skip headings and tables, which do not fit.
- You see the column summary below, never the rows. Do not state specific values, trends or outliers as if you had seen the data; describe what the chart will let the person see instead.
- Use column names exactly as written below, including spaces and capitalisation. A misspelt field renders an empty chart.
- Keep to a single view: one mark with x, y, colour and similar channels. No layers, facets, concatenation or selections, because the controls cannot represent them and the person would lose the ability to adjust the chart.
- Do not add filter transforms. Filtering is not available yet; if the person asks to filter, say so and offer what a chart can do instead, such as colouring by that column or narrowing an axis.
- Aggregate with encoding-level aggregate, bin and timeUnit rather than transforms where you can, since those are what the controls read.

Respecting hand edits:
Each turn lists the spec paths the person set by hand. They chose those values on purpose, so carry them over unchanged unless their request clearly asks for something that conflicts. When you do change or remove one, list it in set_chart's overrides with a reason. A path that no longer applies after a legitimate change (for example a point size after switching to bars) counts as an override too.

The dataset is ${request.datasetFile}: ${request.rowCount} rows, ${request.schema.length} columns.
${request.schema.map(describeColumn).join('\n')}`;
}

/** The per-turn part: the current state, then the request (or the rejection to repair). */
export function buildMessages(request: AgentRequest): Anthropic.Beta.BetaMessageParam[] {
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const turn of request.turns) {
    messages.push({ role: 'user', content: turn.user });
    messages.push({
      role: 'assistant',
      content: turn.chart ? `${turn.assistant}\n\n[Chart update: ${turn.chart}]` : turn.assistant,
    });
  }

  const state = [
    'Current spec:',
    JSON.stringify(request.spec, null, 2),
    '',
    request.editedPaths.length > 0
      ? `Edited by hand: ${request.editedPaths.join(', ')}`
      : 'Edited by hand: nothing yet',
  ].join('\n');

  let content = `${state}\n\nRequest: ${request.message}`;
  if (request.repair) {
    content += [
      '',
      '',
      'You answered this request with the set_chart spec below, and the app rejected it:',
      JSON.stringify(request.repair.rejectedSpec, null, 2),
      '',
      'Problems found:',
      ...request.repair.errors.map(error => `- ${error}`),
      '',
      'Call set_chart again with a corrected spec. This is the only retry.',
    ].join('\n');
  }
  messages.push({ role: 'user', content });
  return messages;
}
