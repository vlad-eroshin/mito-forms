import type { ColumnSchema } from '../data/schema';
import { fromHeatmap, HEATMAP_MARK, toHeatmap } from './heatmap';
import { fromMap, MAP_MARK, toMap } from './map';
import { fromSankey, SANKEY_MARK, toSankey } from './sankey';
import type { Spec } from './spec';

/**
 * Applied when the person switches the mark by hand. A heatmap, a map and a Sankey each need the channels
 * arranged their own way, so going into one or out of one rearranges them; any other switch is
 * left alone. The result is always a chart that draws.
 */
export function withMarkShape(before: Spec, after: Spec, schema: ColumnSchema[]): Spec {
  const from = before.mark.type;
  const to = after.mark.type;
  if (from === to) return after;
  let next = after;
  // Out of the old layout first, into ordinary axes.
  if (from === MAP_MARK) next = fromMap(next);
  else if (from === SANKEY_MARK) next = fromSankey(next);
  else if (from === HEATMAP_MARK && to !== HEATMAP_MARK) {
    next = fromHeatmap(next, to === MAP_MARK || to === SANKEY_MARK ? 'bar' : to);
  }
  // Then into the new one.
  if (to === MAP_MARK) next = toMap(next, schema);
  else if (to === SANKEY_MARK) next = toSankey(next, schema);
  else if (to === HEATMAP_MARK) next = toHeatmap(next);
  return next;
}
