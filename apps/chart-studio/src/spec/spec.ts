import type { ColumnSchema, Row } from '../data/schema';
import { isMap } from './map';
import { mapRenderSpec } from './mapRender';
import { isSankey } from './sankey';
import { sankeyRenderSpec } from './sankeyRender';

export type ChannelDef = {
  field?: string;
  type?: string;
  aggregate?: string;
  bin?: boolean | { step?: number; maxbins?: number };
  timeUnit?: string;
  title?: string;
  stack?: string | boolean | null;
  sort?: string | null;
  axis?: { orient?: string; [key: string]: unknown } | null;
  scale?: { type?: string; scheme?: string; zero?: boolean; domainMin?: number; domainMax?: number };
  [key: string]: unknown;
};

export type MarkDef = {
  type: string;
  opacity?: number;
  size?: number;
  filled?: boolean;
  interpolate?: string;
  point?: boolean;
  color?: string;
  [key: string]: unknown;
};

/**
 * The single source of truth: a single-view Vega-Lite spec, without `$schema` or `data`
 * (the runtime attaches the rows when rendering). `mark` is always the object form.
 */
export type Spec = {
  title?: string;
  mark: MarkDef;
  encoding: {
    x?: ChannelDef;
    y?: ChannelDef;
    color?: ChannelDef;
    size?: ChannelDef;
    facet?: ChannelDef & { columns?: number };
    [channel: string]: ChannelDef | undefined;
  };
  transform?: unknown[];
  config?: Record<string, unknown>;
  [key: string]: unknown;
};

const VEGA_LITE_SCHEMA = 'https://vega.github.io/schema/vega-lite/v5.json';

const THEME = {
  font: 'Geist, Inter, system-ui, sans-serif',
  background: 'transparent',
  view: { stroke: null },
  axis: {
    labelColor: '#5A7187',
    titleColor: '#2C4258',
    titleFontWeight: 500,
    labelFontSize: 11,
    titleFontSize: 11,
    gridColor: '#EAF1F8',
    domainColor: '#C5D8EC',
    tickColor: '#C5D8EC',
  },
  legend: { labelColor: '#2C4258', titleColor: '#2C4258', titleFontWeight: 500 },
};

/** Pixel size of the area the chart is drawn in. */
export type Box = { width: number; height: number };

export type Sizing = {
  width: unknown;
  height: unknown;
  autosize?: unknown;
  /** Whether the chart stretches to fill the box in each direction, or sets its own size and scrolls. */
  fillsWidth: boolean;
  fillsHeight: boolean;
};

/** Narrowest a bar or row may get before the chart grows and scrolls instead of squeezing. */
const X_STEP = 18;
const Y_STEP = 16;
export const DEFAULT_FACET_COLUMNS = 3;
/** The most ranges a "range size" may make before the chart falls back to automatic ranges. */
export const MAX_AXIS_BINS = 200;
export const MAX_COLOR_BINS = 20;

/** How many bands a discrete axis needs, or 0 when the axis is continuous. */
function bandCount(channel: ChannelDef | undefined, schema: ColumnSchema[]): number {
  if (!channel?.field || channel.bin || channel.timeUnit) return 0;
  if (channel.type !== 'nominal' && channel.type !== 'ordinal') return 0;
  return schema.find(column => column.name === channel.field)?.cardinality ?? 0;
}

/**
 * Decide how big the chart is. Normally it fills its box. Two cases cannot: an axis with more
 * categories than fit (each gets a fixed step and the chart scrolls), and small multiples (each
 * panel gets a fixed size, which Vega-Lite requires, and the grid scrolls if it is tall).
 */
export function chartSizing(spec: Spec, schema: ColumnSchema[], box: Box, fit = false): Sizing {
  const facet = spec.encoding.facet;
  if (facet?.field && fit) {
    // Squeeze every panel into the frame, however small that makes them.
    const columns = Math.max(1, Number(facet.columns) || DEFAULT_FACET_COLUMNS);
    const panels = schema.find(column => column.name === facet.field)?.cardinality ?? columns;
    const rows = Math.max(1, Math.ceil(panels / columns));
    return {
      width: Math.max(40, Math.floor((box.width - 140) / columns) - 80),
      height: Math.max(30, Math.floor((box.height - 40) / rows) - 64),
      fillsWidth: true,
      fillsHeight: true,
    };
  }
  if (facet?.field) {
    const columns = Math.max(1, Number(facet.columns) || DEFAULT_FACET_COLUMNS);
    // Room for each panel's own axis, plus the shared legend on the right.
    const width = Math.max(140, Math.floor((box.width - 140) / columns) - 80);
    // Share the height between the rows of panels, within sensible limits for one small chart.
    const panels = schema.find(column => column.name === facet.field)?.cardinality ?? columns;
    const rows = Math.max(1, Math.ceil(panels / columns));
    const height = Math.round(Math.min(420, Math.max(140, (box.height - 40) / rows - 64)));
    // The panels are sized to fit across; the grid scrolls only when its rows do not fit down.
    return { width, height, fillsWidth: true, fillsHeight: rows * (height + 64) + 40 <= box.height };
  }

  const fillsWidth = fit || bandCount(spec.encoding.x, schema) * X_STEP <= box.width - 80;
  const fillsHeight = fit || bandCount(spec.encoding.y, schema) * Y_STEP <= box.height - 60;
  return {
    width: fillsWidth ? 'container' : { step: X_STEP },
    height: fillsHeight ? 'container' : { step: Y_STEP },
    autosize:
      fillsWidth && fillsHeight
        ? { type: 'fit', contains: 'padding' }
        : fillsWidth
          ? { type: 'fit-x', contains: 'padding' }
          : fillsHeight
            ? { type: 'fit-y', contains: 'padding' }
            : undefined,
    fillsWidth,
    fillsHeight,
  };
}

/** The spec handed to Vega: the user's spec plus rows, sizing and the app theme. */
export function toRenderSpec(
  spec: Spec,
  rows: Row[],
  sizing: Pick<Sizing, 'width' | 'height' | 'autosize'> & { fillsHeight?: boolean }
): Record<string, unknown> {
  if (isMap(spec) || isSankey(spec)) {
    return {
      $schema: VEGA_LITE_SCHEMA,
      ...(isMap(spec) ? mapRenderSpec(spec, rows) : sankeyRenderSpec(spec, rows)),
      width: 'container',
      height: 'container',
      autosize: { type: 'fit', contains: 'padding' },
      ...(typeof sizing.width === 'number' ? { width: sizing.width, height: sizing.height } : {}),
      config: mergeConfig(THEME, spec.config ?? {}),
    };
  }
  const { title: _title, config, mark, ...rest } = spec;
  const encoding = { ...spec.encoding };
  if (encoding.facet?.field && !encoding.facet.columns) {
    // Without a column count Vega-Lite lays every panel out in one long row.
    encoding.facet = { ...encoding.facet, columns: DEFAULT_FACET_COLUMNS };
  }
  // A range size far smaller than the column's spread makes one group per step: a legend of a
  // million entries freezes the page. Past the limit, fall back to that many automatic ranges.
  for (const [channel, limit] of [['x', MAX_AXIS_BINS], ['y', MAX_AXIS_BINS], ['color', MAX_COLOR_BINS]] as const) {
    const def = encoding[channel];
    const step = typeof def?.bin === 'object' && def.bin !== null ? def.bin.step : undefined;
    if (!def?.field || typeof step !== 'number' || step <= 0) continue;
    let min = Infinity;
    let max = -Infinity;
    for (const row of rows) {
      const value = row[def.field];
      if (typeof value !== 'number' || Number.isNaN(value)) continue;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    if ((max - min) / step > limit) encoding[channel] = { ...def, bin: { maxbins: limit } };
  }
  const faceted = !!encoding.facet?.field;
  if (!faceted && sizing.fillsHeight === false && encoding.x && !encoding.x.axis?.orient && encoding.x.axis !== null) {
    // On a chart taller than its frame the bottom is far away; start with the value axis in view.
    encoding.x = { ...encoding.x, axis: { ...encoding.x.axis, orient: 'top' } };
  }
  return {
    $schema: VEGA_LITE_SCHEMA,
    ...rest,
    encoding,
    // Keep marks inside the plot when the user narrows an axis domain.
    // Tooltips are on unless the spec says otherwise: hovering a mark shows the values it encodes.
    mark: { clip: true, tooltip: true, ...mark },
    data: { values: rows },
    width: sizing.width,
    height: sizing.height,
    ...(sizing.autosize ? { autosize: sizing.autosize } : {}),
    // Every panel draws its own axes, still on a shared scale, so each can be read on its own.
    ...(faceted ? { resolve: { axis: { x: 'independent', y: 'independent' } } } : {}),
    config: mergeConfig(THEME, config ?? {}),
  };
}

function mergeConfig(base: Record<string, unknown>, over: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] =
      current && value && typeof current === 'object' && typeof value === 'object' && !Array.isArray(value)
        ? { ...(current as object), ...(value as object) }
        : value;
  }
  return out;
}
