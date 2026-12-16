import type { ColumnSchema, Row } from '../data/schema';
import { regionId, type GeoKind } from '../data/geo.js';
import type { ChannelDef, Spec } from './spec';

/**
 * Vega-Lite's mark for map regions. In the stored spec a map is this mark with two channels:
 * `detail` names the column whose values are places, and `color` is the number each place is
 * shaded by. The outlines, the projection and the join between the two are added when rendering.
 */
export const MAP_MARK = 'geoshape';

export const isMap = (spec: Spec) => spec.mark.type === MAP_MARK;

/** Columns whose values name places. A dataset with none cannot be drawn as a map. */
export const geoColumns = (schema: ColumnSchema[]) => schema.filter(column => column.geo);

const isMeasure = (channel: ChannelDef | undefined) => !!channel?.aggregate;

/** A channel as the number a map shades by, or a count of rows when it holds no number. */
function asMeasure(channel: ChannelDef | undefined): ChannelDef {
  if (channel?.field && (channel.aggregate || channel.type === 'quantitative')) {
    const aggregate = channel.aggregate && channel.aggregate !== 'count' ? channel.aggregate : 'mean';
    return { field: channel.field, type: 'quantitative', aggregate };
  }
  return { aggregate: 'count', type: 'quantitative' };
}

/**
 * Lay a chart out as a map: the place column the chart already uses, or the dataset's first one,
 * and the number the chart was measuring, or a count of rows. Returns the spec unchanged when the
 * dataset has no place column.
 */
export function toMap(spec: Spec, schema: ColumnSchema[]): Spec {
  const places = geoColumns(schema);
  if (places.length === 0) return spec;
  const { x, y, color, detail } = spec.encoding;
  const used = [detail, x, y, color].map(channel => channel?.field);
  const place = places.find(column => used.includes(column.name)) ?? places[0];
  const measure = [y, x, color].find(isMeasure) ?? [y, x, color].find(c => c?.field && c.type === 'quantitative');
  const { size: _size, filled: _filled, interpolate: _interpolate, point: _point, ...mark } = spec.mark;
  const colour = asMeasure(measure);
  return {
    ...spec,
    mark: { ...mark, type: MAP_MARK },
    encoding: {
      detail: { field: place.name, type: 'nominal' },
      // A scheme chosen for categories does not suit a number; the default one does.
      color: color?.scale?.scheme && isMeasure(color) ? { ...colour, scale: { scheme: color.scale.scheme } } : colour,
    },
  };
}

/** Lay a map out for another mark: the places along x, the number they were shaded by on y. */
export function fromMap(spec: Spec): Spec {
  const { detail, color, ...rest } = spec.encoding;
  if (!detail?.field) return spec;
  const { scale: _scale, legend: _legend, ...measure } = color ?? { aggregate: 'count', type: 'quantitative' };
  const { projection: _projection, ...top } = spec;
  return {
    ...top,
    encoding: { ...rest, x: { field: detail.field, type: 'nominal', sort: '-y' }, y: measure },
  };
}

export const SUMMARY: Record<string, (values: number[]) => number> = {
  sum: values => values.reduce((a, b) => a + b, 0),
  mean: values => values.reduce((a, b) => a + b, 0) / values.length,
  min: values => Math.min(...values),
  max: values => Math.max(...values),
  median: values => {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  },
};

export type MapData = {
  kind: GeoKind;
  /** One entry per place the rows name: its outline code, its name and its number. */
  regions: { id: number; region: string; value: number }[];
  /** Rows whose place name the map does not know. */
  unmatched: number;
};

/** Which kind of place a column holds, judged from the rows in view. */
function kindOf(rows: Row[], field: string): GeoKind {
  let states = 0;
  let countries = 0;
  const seen = new Set<unknown>();
  for (const row of rows) {
    const value = row[field];
    if (seen.has(value)) continue;
    seen.add(value);
    if (regionId('us-state', value) !== undefined) states++;
    if (regionId('country', value) !== undefined) countries++;
  }
  return states >= countries ? 'us-state' : 'country';
}

/** Summarise the rows per place: the number the map shades each region by. */
export function mapData(spec: Spec, rows: Row[], kind?: GeoKind): MapData {
  const field = spec.encoding.detail?.field ?? '';
  const color = spec.encoding.color;
  const resolved = kind ?? kindOf(rows, field);
  const groups = new Map<number, { region: string; count: number; values: number[] }>();
  let unmatched = 0;
  for (const row of rows) {
    const id = regionId(resolved, row[field]);
    if (id === undefined) {
      unmatched++;
      continue;
    }
    let group = groups.get(id);
    if (!group) groups.set(id, (group = { region: String(row[field]), count: 0, values: [] }));
    group.count++;
    const value = color?.field ? row[color.field] : undefined;
    if (typeof value === 'number' && !Number.isNaN(value)) group.values.push(value);
  }
  const summarise = color?.field ? (SUMMARY[color.aggregate ?? 'mean'] ?? null) : null;
  const regions = Array.from(groups, ([id, group]) => ({
    id,
    region: group.region,
    value: summarise ? (group.values.length > 0 ? summarise(group.values) : NaN) : group.count,
  })).filter(region => !Number.isNaN(region.value));
  return { kind: resolved, regions, unmatched };
}

const SUMMARY_NAME: Record<string, string> = { sum: 'Total', mean: 'Average', median: 'Median', min: 'Lowest', max: 'Highest' };

/** What the legend and the tooltip call the number. */
export function measureTitle(color: ChannelDef | undefined): string {
  if (typeof color?.title === 'string' && color.title) return color.title;
  if (!color?.field) return 'Count of rows';
  return `${SUMMARY_NAME[color.aggregate ?? 'mean'] ?? 'Average'} ${color.field}`;
}
