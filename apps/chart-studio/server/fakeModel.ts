import type { AgentRequest, AgentResponse } from '../src/agent/protocol';

/**
 * A stand-in for the model, used when CHART_STUDIO_MODEL=fake. It lets the whole turn pipeline
 * (request, validation, repair retry, failure log) run with no credentials and no cost.
 *
 * It understands a handful of phrases and nothing else:
 *   "bar" / "line" / "area" / "point"  switch the mark
 *   "broken"                            sends a spec with an unknown field, then repairs it
 *   "hopeless"                          sends a broken spec even on the retry
 */
export function fakeModel(request: AgentRequest): AgentResponse {
  const text = request.message.toLowerCase();
  const base = { model: 'fake', usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 } };
  const broken = {
    ...request.spec,
    encoding: { ...request.spec.encoding, x: { field: 'no_such_column', type: 'quantitative' } },
  };

  if (text.includes('hopeless') || (text.includes('broken') && !request.repair)) {
    return { ...base, text: 'Here is the chart.', setChart: { spec: broken, overrides: [] } };
  }
  if (request.repair) {
    return { ...base, text: 'Fixed the field name.', setChart: { spec: request.spec, overrides: [] } };
  }
  if (request.trigger) {
    return { ...base, text: `The chart already works as ${request.trigger.to}; no change needed.` };
  }
  const mark = ['bar', 'line', 'area', 'point'].find(m => text.includes(m));
  if (mark) {
    return {
      ...base,
      text: `Switched the chart to ${mark} marks.`,
      setChart: { spec: { ...request.spec, mark: { ...request.spec.mark, type: mark } }, overrides: [] },
    };
  }
  return { ...base, text: 'The fake model only understands mark names, "broken" and "hopeless".' };
}
