import type { Row } from '../data/schema';

export type ChannelDef = {
  field?: string;
  type?: string;
  aggregate?: string;
  bin?: boolean | { step?: number; maxbins?: number };
  timeUnit?: string;
  title?: string;
  stack?: string | boolean | null;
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
  encoding: { x?: ChannelDef; y?: ChannelDef; color?: ChannelDef; [channel: string]: ChannelDef | undefined };
  transform?: unknown[];
  config?: Record<string, unknown>;
  [key: string]: unknown;
};

const VEGA_LITE_SCHEMA = 'https://vega.github.io/schema/vega-lite/v5.json';

const THEME = {
  font: 'Inter, system-ui, sans-serif',
  background: 'transparent',
  view: { stroke: null },
  axis: {
    labelColor: '#A8A29E',
    titleColor: '#78716C',
    titleFontWeight: 500,
    labelFontSize: 11,
    titleFontSize: 11,
    gridColor: '#F5F5F4',
    domainColor: '#D6D3D1',
    tickColor: '#D6D3D1',
  },
  legend: { labelColor: '#57534E', titleColor: '#78716C', titleFontWeight: 500 },
};

/** The spec handed to Vega: the user's spec plus rows, sizing and the app theme. */
export function toRenderSpec(spec: Spec, rows: Row[]): Record<string, unknown> {
  const { title: _title, config, mark, ...rest } = spec;
  return {
    $schema: VEGA_LITE_SCHEMA,
    ...rest,
    // Keep marks inside the plot when the user narrows an axis domain.
    mark: { clip: true, ...mark },
    data: { values: rows },
    width: 'container',
    height: 'container',
    autosize: { type: 'fit', contains: 'padding' },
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
