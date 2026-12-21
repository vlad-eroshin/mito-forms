/**
 * Splits a Vega-Lite spec into its shape and its data, so a chart can be told about new rows
 * without being rebuilt.
 *
 * Every inline `data: { values: [...] }`, wherever it sits (the chart's own rows, a layer's, the
 * table a map looks its numbers up in), is moved to a named dataset at the top of the spec. What
 * is left describes the chart and nothing else: two specs with the same shape differ only in
 * their rows, and the drawn chart can take the new rows as they are.
 */
export type LivePlan = {
  /** The spec to draw, with its data as named datasets. */
  spec: Record<string, unknown>;
  /** The spec without its data. Equal shapes mean only the rows changed. */
  shape: string;
  datasets: Record<string, unknown[]>;
};

export function livePlan(spec: Record<string, unknown>): LivePlan {
  const datasets: Record<string, unknown[]> = {};
  const hoist = (node: unknown, key?: string): unknown => {
    if (Array.isArray(node)) return node.map(item => hoist(item));
    if (!node || typeof node !== 'object') return node;
    const object = node as Record<string, unknown>;
    if (key === 'data' && Array.isArray(object.values)) {
      const name = `studio_${Object.keys(datasets).length}`;
      datasets[name] = object.values;
      const { values: _values, ...rest } = object;
      return { ...rest, name };
    }
    return Object.fromEntries(Object.entries(object).map(([k, value]) => [k, hoist(value, k)]));
  };
  const shaped = hoist(spec) as Record<string, unknown>;
  return { spec: { ...shaped, datasets }, shape: JSON.stringify(shaped), datasets };
}
