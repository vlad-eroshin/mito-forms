import type { ChannelDef, Spec } from './spec';

/** Vega-Lite's mark for a heatmap: one rectangle per pair of positions, coloured by a number. */
export const HEATMAP_MARK = 'rect';

const isMeasure = (channel: ChannelDef | undefined) => !!channel?.aggregate;

/** A channel as a heatmap axis: ranges for a number, the values themselves for anything else. */
function asDimension(channel: ChannelDef | undefined): ChannelDef | undefined {
  if (!channel?.field) return undefined;
  const { field, timeUnit, title } = channel;
  const number = channel.type === 'quantitative';
  // A date unit gets one cell per unit when it is read as ordered categories.
  const type = timeUnit && channel.type === 'temporal' ? 'ordinal' : channel.type;
  return {
    field,
    type,
    ...(number ? { bin: channel.bin ?? true } : {}),
    ...(timeUnit ? { timeUnit } : {}),
    ...(title ? { title } : {}),
  };
}

/** A channel as the number a heatmap colours by, or a count of rows when it holds no number. */
function asMeasure(channel: ChannelDef | undefined): ChannelDef {
  if (channel?.field && (channel.aggregate || channel.type === 'quantitative')) {
    return { field: channel.field, type: 'quantitative', aggregate: channel.aggregate ?? 'mean' };
  }
  return { aggregate: 'count', type: 'quantitative' };
}

/** A category the colour channel holds, which can go on an axis or stay as a colour. */
const colourCategory = (channel: ChannelDef | undefined) =>
  channel?.field && !channel.aggregate && channel.type !== 'quantitative' ? channel : undefined;

/**
 * Lay a chart out as a heatmap: a category, a date or ranges of a number on each axis, and a
 * summarised number on colour. The number comes from whichever axis was aggregated, else from a
 * numeric colour, else it is a count of rows. A category on colour takes the axis the number left.
 */
export function toHeatmap(spec: Spec): Spec {
  const { x, y, color, size: _size, ...rest } = spec.encoding;
  const measureAxis = isMeasure(y) ? 'y' : isMeasure(x) ? 'x' : null;
  const freed = asDimension(colourCategory(color));
  const encoding = {
    ...rest,
    x: measureAxis === 'x' ? freed : asDimension(x),
    y: measureAxis === 'y' ? freed : asDimension(y),
    color: asMeasure(measureAxis ? spec.encoding[measureAxis] : color),
  };
  const { size: _markSize, filled: _filled, interpolate: _interpolate, point: _point, ...mark } = spec.mark;
  return { ...spec, mark: { ...mark, type: HEATMAP_MARK }, encoding: dropEmpty(encoding) };
}

/**
 * Lay a heatmap out for another mark, so the number it coloured by is not lost. For bar, line and
 * area it goes on y, and a category that was on y becomes the colour. For points every row is
 * drawn again: the ranges and the summary go.
 */
export function fromHeatmap(spec: Spec, mark: string): Spec {
  const { x, y, color, ...rest } = spec.encoding;
  if (!isMeasure(color) || isMeasure(x) || isMeasure(y)) return spec;
  if (mark === 'point' || mark === 'circle') {
    const raw = (channel: ChannelDef | undefined) =>
      channel?.field ? { field: channel.field, type: channel.type, ...(channel.title ? { title: channel.title } : {}) } : undefined;
    return { ...spec, encoding: dropEmpty({ ...rest, x: raw(x), y: raw(y), color: raw(color) }) };
  }
  const { scale: _scale, ...measure } = color!;
  const series = y?.field && !y.bin && y.type !== 'quantitative' ? { field: y.field, type: y.type } : undefined;
  return { ...spec, encoding: dropEmpty({ ...rest, x, y: measure, color: series }) };
}

function dropEmpty(encoding: Spec['encoding']): Spec['encoding'] {
  return Object.fromEntries(Object.entries(encoding).filter(([, channel]) => channel !== undefined));
}

/**
 * Applied when the person switches the mark by hand: into a heatmap or out of one, the channels
 * are rearranged so the chart that appears is a sensible one. Any other switch is left alone.
 */
export function withHeatmapShape(before: Spec, after: Spec): Spec {
  const was = before.mark.type === HEATMAP_MARK;
  const is = after.mark.type === HEATMAP_MARK;
  if (is && !was) return toHeatmap(after);
  if (was && !is) return fromHeatmap(after, after.mark.type);
  return after;
}
