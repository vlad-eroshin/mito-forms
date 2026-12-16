import type { ColumnSchema, Row } from '../data/schema';
import { SUMMARY } from './map.js';
import type { ChannelDef, Spec } from './spec';

/**
 * A Sankey diagram: rows flowing through a sequence of category columns. It is the one mark that
 * is not Vega-Lite's. In the stored spec everything particular to it sits on the mark:
 * `mark.stages` names the columns, left to right, and `encoding.size` is what a band's thickness
 * measures: a count of rows, or a number summarised per path (summed, averaged and so on). The layout and the Vega-Lite it is drawn with
 * are worked out when rendering.
 */
export const SANKEY_MARK = 'sankey';
export const MIN_STAGES = 2;
export const MAX_STAGES = 4;
/** How many values a stage shows before the smallest are merged into "Other". */
export const DEFAULT_VALUES_PER_STAGE = 12;
const OTHER = 'Other';
const EMPTY = '(none)';
/** A column with more distinct values than this makes a stage nobody can read. */
const MAX_STAGE_CARDINALITY = 40;

export const isSankey = (spec: Spec) => spec.mark.type === SANKEY_MARK;

/** Columns that can be a stage: categories with a handful of values. A dataset needs two. */
export const stageColumns = (schema: ColumnSchema[]) =>
  schema.filter(
    column =>
      (column.type === 'nominal' || column.type === 'ordinal') &&
      column.cardinality >= 2 &&
      column.cardinality <= MAX_STAGE_CARDINALITY
  );

export const canSankey = (schema: ColumnSchema[]) => stageColumns(schema).length >= MIN_STAGES;

/** The stage columns a spec names, in order. */
export function stagesOf(spec: Spec): string[] {
  const stages = spec.mark.stages;
  return Array.isArray(stages) ? stages.filter((s): s is string => typeof s === 'string').slice(0, MAX_STAGES) : [];
}

const COUNT: ChannelDef = { aggregate: 'count', type: 'quantitative' };

/** Keys of the mark that only a Sankey reads. */
const SANKEY_KEYS = ['stages', 'colorBy', 'nodeWidth', 'nodePadding', 'labels', 'maxPerStage'];

/**
 * Lay a chart out as a Sankey: the category columns the chart already uses become the stages,
 * topped up from the dataset's own, and a number the chart was summing becomes the band size.
 * Returns the spec unchanged when the dataset has fewer than two columns that can be a stage.
 */
export function toSankey(spec: Spec, schema: ColumnSchema[]): Spec {
  const candidates = stageColumns(schema).map(column => column.name);
  if (candidates.length < MIN_STAGES) return spec;
  const { x, y, color, facet, detail } = spec.encoding;
  const used = [x, y, color, facet, detail].map(channel => channel?.field).filter((f): f is string => !!f);
  const stages = [...new Set(used.filter(field => candidates.includes(field)))].slice(0, 3);
  for (const name of candidates) {
    if (stages.length >= MIN_STAGES) break;
    if (!stages.includes(name)) stages.push(name);
  }
  // A number the chart was already summarising carries over, with its aggregate.
  const measured = [y, x, color].find(c => c?.field && c.aggregate && c.aggregate in SUMMARY);
  const size: ChannelDef = measured ? { field: measured.field, aggregate: measured.aggregate, type: 'quantitative' } : COUNT;
  const { title, config } = spec;
  return {
    ...(title !== undefined ? { title } : {}),
    mark: { type: SANKEY_MARK, stages },
    encoding: { size },
    ...(config !== undefined ? { config } : {}),
  };
}

/** Lay a Sankey out for another mark: the first stage along x, the band size on y, the second stage as colour. */
export function fromSankey(spec: Spec): Spec {
  const [first, second] = stagesOf(spec);
  const mark = Object.fromEntries(Object.entries(spec.mark).filter(([key]) => !SANKEY_KEYS.includes(key))) as Spec['mark'];
  if (!first) return { ...spec, mark };
  const { size, ...rest } = spec.encoding;
  return {
    ...spec,
    mark,
    encoding: {
      ...rest,
      x: { field: first, type: 'nominal', sort: '-y' },
      y: size?.aggregate ? size : COUNT,
      ...(second ? { color: { field: second, type: 'nominal' } } : {}),
    },
  };
}

/** What a band's thickness measures, in words. */
export function flowTitle(size: ChannelDef | undefined): string {
  if (size?.title) return size.title;
  if (!size?.field || size.aggregate === 'count') return 'Count of rows';
  const how = size.aggregate ?? 'sum';
  return `${how[0].toUpperCase()}${how.slice(1)} of ${size.field}`;
}

/** A title that says what the diagram shows now, for when its stages or measure change by hand. */
export function sankeyTitle(spec: Spec): string {
  const path = stagesOf(spec).join(' → ');
  const size = spec.encoding.size;
  return !size?.field || size.aggregate === 'count' ? path : `${flowTitle(size)}: ${path}`;
}

export type Flows = {
  stages: string[];
  /** One entry per value of each stage that takes part in a flow. */
  nodes: { id: string; stage: number; name: string }[];
  links: { source: string; target: string; value: number }[];
};

/**
 * Summarise the rows as flows between neighbouring stages. A stage keeps its largest values and
 * merges the rest into "Other", so a column with many values still makes a readable diagram.
 */
export function sankeyFlows(spec: Spec, rows: Row[]): Flows {
  const stages = stagesOf(spec);
  const size = spec.encoding.size;
  const summarise = size?.field && size.aggregate !== 'count' ? (SUMMARY[size.aggregate ?? 'sum'] ?? SUMMARY.sum) : null;
  const measure = summarise ? size?.field : undefined;
  // A sum is shared out by amount; any other summary is of the rows on a path, so rows count once.
  const summed = summarise === SUMMARY.sum;
  const limit = Math.max(2, Number(spec.mark.maxPerStage) || DEFAULT_VALUES_PER_STAGE);
  const label = (row: Row, stage: string) => {
    const value = row[stage];
    return value === null || value === undefined || value === '' ? EMPTY : String(value);
  };
  /** The row's number, or undefined when it has none to contribute. */
  const amount = (row: Row) => {
    if (!measure) return 1;
    const value = row[measure];
    return typeof value === 'number' && !Number.isNaN(value) ? value : undefined;
  };
  /** How much a row counts towards which values a stage keeps. */
  const weight = (row: Row) => {
    const value = amount(row);
    if (value === undefined) return 0;
    return summed ? Math.max(0, value) : 1;
  };

  // Which values of each stage are kept by name.
  const kept = stages.map(stage => {
    const totals = new Map<string, number>();
    for (const row of rows) totals.set(label(row, stage), (totals.get(label(row, stage)) ?? 0) + weight(row));
    const ranked = [...totals].filter(([, total]) => total > 0).sort((a, b) => b[1] - a[1]);
    return new Set(ranked.slice(0, ranked.length > limit ? limit - 1 : limit).map(([name]) => name));
  });
  const nameAt = (row: Row, i: number) => {
    const name = label(row, stages[i]);
    return kept[i].has(name) ? name : OTHER;
  };

  const nodes = new Map<string, Flows['nodes'][number]>();
  const links = new Map<string, Flows['links'][number] & { values: number[] }>();
  const node = (stage: number, name: string) => {
    const id = `${stage}:${name}`;
    if (!nodes.has(id)) nodes.set(id, { id, stage, name });
    return id;
  };
  for (const row of rows) {
    const value = amount(row);
    if (value === undefined) continue;
    for (let i = 0; i + 1 < stages.length; i++) {
      const source = `${i}:${nameAt(row, i)}`;
      const target = `${i + 1}:${nameAt(row, i + 1)}`;
      const key = `${source}\u0000${target}`;
      const link = links.get(key);
      if (link) link.values.push(value);
      else links.set(key, { source, target, value: 0, values: [value] });
    }
  }
  // A band needs a positive thickness; a path whose summary is zero or below is not drawn.
  const drawn = [...links.values()]
    .map(({ values, ...link }) => ({ ...link, value: summarise ? summarise(values) : values.length }))
    .filter(link => link.value > 0);
  for (const link of drawn) {
    for (const id of [link.source, link.target]) {
      const at = id.indexOf(':');
      node(Number(id.slice(0, at)), id.slice(at + 1));
    }
  }
  return { stages, nodes: [...nodes.values()], links: drawn };
}
