import type { AgentRequest, AgentResponse } from '../src/agent/protocol';
import { baselineGroups } from '../src/controls/panelBaseline.js';
import { toHeatmap } from '../src/spec/heatmap.js';
import { toMap } from '../src/spec/map.js';
import { toSankey } from '../src/spec/sankey.js';

/**
 * A stand-in for the model, used when CHART_STUDIO_MODEL=fake. It lets the whole turn pipeline
 * (request, validation, repair retry, failure log) run with no credentials and no cost.
 *
 * It understands a handful of phrases and nothing else:
 *   "bar" / "line" / "area" / "point"  switch the mark
 *   "heatmap"                           lays the chart out as a heatmap
 *   "map"                               lays the chart out as a map, when the dataset has a place column
 *   "sankey"                            lays the chart out as a Sankey, when the dataset has two category columns
 *   "control"                           fills the contextual editor: a section per chart element, one of its own, and two suggestions
 *   "broken"                            sends a spec with an unknown field, then repairs it
 *   "hopeless"                          sends a broken spec even on the retry
 *   "filter"                            shows a filter panel for the first number and category columns
 *   "bad filter"                        sends a panel with an unknown component, then repairs it
 */
export function fakeModel(request: AgentRequest): AgentResponse {
  const text = request.message.toLowerCase();
  const base = { model: 'fake', usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 } };
  const broken = {
    ...request.spec,
    encoding: { ...request.spec.encoding, x: { field: 'no_such_column', type: 'quantitative' } },
  };

  if (request.catalog && (text.includes('filter') || request.filterRepair)) {
    const bad = text.includes('bad filter') && !request.filterRepair;
    return { ...base, text: 'Here are some filters.', setFilters: { messages: fakeFilterMessages(request, bad) } };
  }
  if (text.includes('hopeless') || (text.includes('broken') && !request.repair)) {
    return { ...base, text: 'Here is the chart.', setChart: { spec: broken, overrides: [] } };
  }
  if (request.repair) {
    return { ...base, text: 'Fixed the field name.', setChart: { spec: request.spec, overrides: [] } };
  }
  if (request.trigger) {
    return { ...base, text: 'The chart already works; no change needed.' };
  }
  if (text.includes('control') || text.includes('contextual editor') || text.includes('agent editor')) {
    const spec = { ...request.spec, mark: { ...request.spec.mark, strokeWidth: 2 } };
    // The same sections the app builds by rule, plus the things only a model sends.
    const panel: unknown[] = baselineGroups(spec).map(({ element, rows }, index) => ({
      element,
      ...(index > 2 ? { open: false } : {}),
      rows: rows.map(use => ({ use })),
    }));
    panel.push({
      element: 'other',
      title: 'Legend text',
      open: false,
      rows: [
        { label: 'Label size', path: 'config.legend.labelFontSize', type: 'slider', min: 8, max: 18, step: 1 },
        // Described over a path an existing control handles: the app turns it into that control, already listed.
        { label: 'Opacity', path: 'mark.opacity', type: 'slider', min: 0, max: 1, step: 0.05 },
        // Turned down by the app: no such control.
        { use: 'nonsense' },
      ],
    });
    return {
      ...base,
      text: 'Set up the contextual editor for this chart.',
      setChart: {
        spec,
        overrides: [],
        panel,
        suggestions: [
          { label: 'As bars', prompt: 'Make it a bar chart' },
          { label: 'As a heatmap', prompt: 'Show it as a heatmap' },
        ],
      },
    };
  }
  if (text.includes('sankey')) {
    const spec = toSankey(request.spec, request.schema);
    return spec === request.spec
      ? { ...base, text: 'This dataset has fewer than two category columns, so it cannot be drawn as a Sankey.' }
      : { ...base, text: 'Laid the chart out as a Sankey.', setChart: { spec, overrides: [] } };
  }
  if (/\bmap\b/.test(text)) {
    const spec = toMap(request.spec, request.schema);
    return spec === request.spec
      ? { ...base, text: 'This dataset has no column that names places, so it cannot be drawn as a map.' }
      : { ...base, text: 'Laid the chart out as a map.', setChart: { spec, overrides: [] } };
  }
  if (text.includes('heatmap')) {
    return { ...base, text: 'Laid the chart out as a heatmap.', setChart: { spec: toHeatmap(request.spec), overrides: [] } };
  }
  const mark = ['bar', 'line', 'area', 'point'].find(m => text.includes(m));
  if (mark) {
    return {
      ...base,
      text: `Switched the chart to ${mark} marks.`,
      setChart: { spec: { ...request.spec, mark: { ...request.spec.mark, type: mark } }, overrides: [] },
    };
  }
  return { ...base, text: 'The fake model only understands mark names, "heatmap", "control", "filter", "broken" and "hopeless".' };
}

function fakeFilterMessages(request: AgentRequest, bad: boolean): unknown[] {
  const surfaceId = 'filters';
  const number = request.schema.find(c => c.type === 'quantitative' && c.min !== undefined);
  const category = Object.keys(request.categories ?? {})[0];
  const filters: unknown[] = [];
  const components: Record<string, unknown>[] = [];
  const sets: string[] = [];
  if (number) {
    const i = filters.length;
    filters.push({ column: number.name, kind: 'range', min: number.min, max: number.max, on: true });
    sets.push(`set${i}`);
    components.push(
      { id: `set${i}`, component: bad ? 'RangeBrush' : 'FieldSet', title: number.name, children: [`range${i}`] },
      {
        id: `range${i}`,
        component: 'RangeField',
        min: number.min,
        max: number.max,
        low: { '@path': `/filters/${i}/min` },
        high: { '@path': `/filters/${i}/max` },
        histogram: { '@path': `/histograms/${i}` },
      }
    );
  }
  if (category) {
    const i = filters.length;
    const values = request.categories![category];
    filters.push({ column: category, kind: 'oneOf', values, on: true });
    sets.push(`set${i}`);
    components.push(
      { id: `set${i}`, component: 'FieldSet', title: category, children: [`values${i}`] },
      { id: `values${i}`, component: 'MultiSelect', value: { '@path': `/filters/${i}/values` }, options: values.map(v => ({ label: v, value: v })) }
    );
  }
  return [
    { version: '1.0', createSurface: { surfaceId, catalogId: request.catalog!.catalogId } },
    { version: '1.0', updateDataModel: { surfaceId, path: '/', value: { filters } } },
    { version: '1.0', updateComponents: { surfaceId, components: [{ id: 'root', component: 'Form', layout: 'strip', children: sets }, ...components] } },
  ];
}
