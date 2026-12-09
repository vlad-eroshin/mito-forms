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

/** Read a dotted path. Returns undefined when any step is missing. */
export function getPath(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Immutably write a dotted path. Writing `undefined` removes the key, and any parent object
 * left empty by the removal is removed too, so the spec never accumulates `{}` leftovers.
 */
export function setPath<T extends object>(source: T, path: string, value: unknown): T {
  return write(source, path.split('.'), value) as T;
}

function write(node: unknown, keys: string[], value: unknown): unknown {
  const [key, ...rest] = keys;
  const base: Record<string, unknown> =
    node !== null && typeof node === 'object' && !Array.isArray(node)
      ? { ...(node as Record<string, unknown>) }
      : {};
  const next = rest.length === 0 ? value : write(base[key], rest, value);
  const isEmptyObject =
    next !== null && typeof next === 'object' && !Array.isArray(next) && Object.keys(next).length === 0;
  if (next === undefined || (rest.length > 0 && isEmptyObject)) {
    delete base[key];
  } else {
    base[key] = next;
  }
  return base;
}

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
    height: 340,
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
