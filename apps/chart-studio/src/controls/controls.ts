import {
  AccessorType,
  readFieldValue,
  setDataPath as setPath,
  getDataPath as getPath,
  writeFieldValue,
  type DataSourceBinding,
  type InputField,
  type InputOption,
  type ParamValue,
} from '@mito-forms/core';
import type { ColumnSchema } from '../data/schema';
import { DEFAULT_FACET_COLUMNS, type ChannelDef, type Spec } from '../spec/spec';
import { HEATMAP_MARK } from '../spec/heatmap';
import { geoColumns, MAP_MARK } from '../spec/map';
import { canSankey, SANKEY_MARK } from '../spec/sankey';
import { exceptOnSankey, sankeyControls } from './sankeyControls';
import { GEO_LABEL } from '../data/geo';

/**
 * One chart control: a mito-forms field bound to a place in the Vega-Lite spec.
 *
 * A control holds no value of its own. Most are purely declared: the field names its `dataPath`
 * in the spec and mito-forms reads and writes it there. The few with real logic (binding a channel
 * to a column, targeting whichever axis is numeric) supply `read` and `write` instead.
 *
 * `render` is a JMESPath condition evaluated against the spec (exposed to expressions as
 * `_CONTEXT`); when it is false the field is not drawn.
 */
export type Control = {
  name: string;
  fieldset: string;
  /** True when the field's `dataPath` does all the reading and writing. */
  declared: boolean;
  /** Spec path this control edits, recorded in `editedPaths` when the user changes it. */
  path: (spec: Spec) => string;
  field: Omit<InputField, 'name' | 'value' | 'render'>;
  render?: string;
  read: (spec: Spec) => ParamValue;
  write: (spec: Spec, value: ParamValue) => Spec;
};

type CustomControl = Omit<Control, 'declared'>;

/** A control whose field declares its own place in the spec. Nothing here is code. */
export function declared(def: {
  name: string;
  fieldset: string;
  render?: string;
  field: Control['field'] & { dataPath: string };
}): Control {
  const field: InputField = { ...def.field, name: def.name };
  return {
    ...def,
    declared: true,
    path: () => def.field.dataPath,
    read: spec => readFieldValue(field, spec) ?? null,
    write: (spec, value) => writeFieldValue(field, spec, value),
  };
}

export const custom = (control: CustomControl): Control => ({ ...control, declared: false });

/** `collapsed` sections start folded: the options people reach for less often. */
export type ControlFieldset = { name: string; title: string; collapsed?: boolean };

export const FIELDSETS: ControlFieldset[] = [
  { name: 'chart', title: 'Chart' },
  { name: 'shape', title: 'Data shaping' },
  { name: 'mark', title: 'Mark', collapsed: true },
  { name: 'axes', title: 'Axes', collapsed: true },
  { name: 'tooltip', title: 'Tooltip', collapsed: true },
  { name: 'look', title: 'Appearance', collapsed: true },
];

/** The Full editor's sections. It holds every option there is, so the axes get a section each. */
export const FULL_FIELDSETS: ControlFieldset[] = [
  { name: 'chart', title: 'Chart' },
  { name: 'shape', title: 'Data shaping' },
  { name: 'mark', title: 'Mark', collapsed: true },
  { name: 'xAxis', title: 'X axis', collapsed: true },
  { name: 'yAxis', title: 'Y axis', collapsed: true },
  { name: 'size', title: 'Size', collapsed: true },
  { name: 'tooltip', title: 'Tooltip', collapsed: true },
  { name: 'look', title: 'Colour and appearance', collapsed: true },
];

export const NONE = '__none__';
const COUNT = '__count__';

/** Id of the data source holding the dataset's column schema. The app supplies it per dataset. */
export const COLUMNS_SOURCE = 'columns';

/**
 * Declares that a dropdown's options are the dataset's columns, optionally preceded by fixed
 * entries such as "None". The JMESPath turns each column into an option; nothing is baked in, so
 * the same declaration serves every dataset.
 */
function columnOptions(leading: InputOption[] = []): DataSourceBinding[] {
  // Each column names the icon for its type; the registry supplies the drawings.
  const columns = '[].{value: name, label: name, icon: type}';
  return [
    {
      datasourceId: COLUMNS_SOURCE,
      targetProperty: 'options',
      accessor: {
        type: AccessorType.JsonPath,
        jsonPath: leading.length ? `[\`${JSON.stringify(leading)}\`, ${columns}][]` : columns,
      },
    },
  ];
}

// --- JMESPath conditions over the spec -----------------------------------------------------------

const X = '_CONTEXT.encoding.x';
const Y = '_CONTEXT.encoding.y';
const MARK = '_CONTEXT.mark.type';
export const oneOf = (expr: string, values: string[]) => `contains(\`${JSON.stringify(values)}\`, ${expr})`;
/** The JMESPath library reads a bare `!a.b` as `(!a).b`, which is always null; the brackets are required. */
export const not = (expr: string) => `!(${expr})`;
export const isQuantitative = (channel: string) => `${channel}.type == 'quantitative'`;
const isDiscrete = (channel: string) => oneOf(`${channel}.type`, ['nominal', 'ordinal', 'temporal']);

export const CONDITIONS = {
  /**
   * The number on one axis can be summarised: the other axis is a category, a date or binned
   * ranges. Also true whenever an aggregate is already set, so it can always be seen and changed.
   */
  canAggregate:
    `(${isDiscrete(X)} && ${isQuantitative(Y)}) || (${isDiscrete(Y)} && ${isQuantitative(X)})` +
    ` || (${X}.bin && ${isQuantitative(Y)}) || (${Y}.bin && ${isQuantitative(X)})` +
    ` || ${X}.aggregate || ${Y}.aggregate` +
    // A heatmap summarises the number on colour, not one on an axis.
    ` || (${MARK} == '${HEATMAP_MARK}' && (${isQuantitative('_CONTEXT.encoding.color')} || _CONTEXT.encoding.color.aggregate))` +
    // A map summarises the rows of each place the same way.
    ` || (${MARK} == '${MAP_MARK}' && _CONTEXT.encoding.color.field)` +
    // A Sankey summarises the band size column per path.
    ` || (${MARK} == '${SANKEY_MARK}' && _CONTEXT.encoding.size.field)`,
  /** A category on one axis and a number on the other: the categories can be ordered by the number. */
  canSort:
    `(${oneOf(`${X}.type`, ['nominal', 'ordinal'])} && ${isQuantitative(Y)})` +
    ` || (${oneOf(`${Y}.type`, ['nominal', 'ordinal'])} && ${isQuantitative(X)})`,
  hasX: `${X}.field || ${X}.aggregate`,
  hasY: `${Y}.field || ${Y}.aggregate`,
  xTemporal: `${X}.type == 'temporal'`,
  xContinuousScale: `${isQuantitative(X)} && ${not(`${X}.bin`)}`,
  yQuantitative: `${isQuantitative(Y)} && ${not(`${Y}.bin`)}`,
  canStack: `${oneOf(MARK, ['bar', 'area'])} && _CONTEXT.encoding.color.field`,
  pointLike: oneOf(MARK, ['point', 'circle']),
  isPoint: `${MARK} == 'point'`,
  lineLike: oneOf(MARK, ['line', 'area']),
  isLine: `${MARK} == 'line'`,
  /** Colour follows the data: a column, or a count of rows as on a heatmap. */
  colorBound: '_CONTEXT.encoding.color.field || _CONTEXT.encoding.color.aggregate',
  /** Anything that draws a legend: colour or size bound to a column. */
  hasLegend:
    '_CONTEXT.encoding.color.field || _CONTEXT.encoding.color.aggregate || _CONTEXT.encoding.size.field',
  sizeUnbound: `${oneOf(MARK, ['point', 'circle'])} && ${not('_CONTEXT.encoding.size.field')}`,
  faceted: '_CONTEXT.encoding.facet.field',
  colorUnbound: not('_CONTEXT.encoding.color.field || _CONTEXT.encoding.color.aggregate'),
  isHeatmap: `${MARK} == '${HEATMAP_MARK}'`,
  isMap: `${MARK} == '${MAP_MARK}'`,
  /** A map has no axes: its positions come from the outlines. */
  hasAxes: `${MARK} != '${MAP_MARK}'`,
};

// --- Helpers -------------------------------------------------------------------------------------

export const options = (values: [string, string][]): InputOption[] =>
  values.map(([value, label]) => ({ value, label }));

/** The axis holding the number when the other axis is discrete; the target of aggregate and stack. */
export function measureAxis(spec: Spec): 'x' | 'y' {
  const { x, y } = spec.encoding;
  // An axis that is already aggregated is the measure, whatever the other one holds.
  if (x?.aggregate && !y?.aggregate) return 'x';
  // A binned axis holds ranges, not the number being measured.
  if (y?.type === 'quantitative' && !y.bin) return 'y';
  if (x?.type === 'quantitative' && !x.bin) return 'x';
  return 'y';
}

/** The channel an aggregate applies to: colour on a heatmap, the measure axis on anything else. */
const measureChannel = (spec: Spec): 'x' | 'y' | 'color' | 'size' =>
  spec.mark.type === SANKEY_MARK
    ? 'size'
    : spec.mark.type === HEATMAP_MARK || spec.mark.type === MAP_MARK
      ? 'color'
      : measureAxis(spec);

/** The axis holding the categories when the other holds the number; the target of sort. */
const categoryAxis = (spec: Spec): 'x' | 'y' => (measureAxis(spec) === 'y' ? 'x' : 'y');

function channelFieldValue(channel: ChannelDef | undefined): string {
  if (!channel) return NONE;
  if (!channel.field) return channel.aggregate === 'count' ? COUNT : NONE;
  return channel.field;
}

/** Bind a channel to a column. Everything tied to the previous column (label, scale, bin) is dropped. */
function bindChannel(spec: Spec, channel: string, value: string, schema: ColumnSchema[]): Spec {
  if (value === NONE) return setPath(spec, `encoding.${channel}`, undefined);
  if (value === COUNT) {
    return setPath(spec, `encoding.${channel}`, { aggregate: 'count', type: 'quantitative' });
  }
  const column = schema.find(c => c.name === value);
  if (!column) return spec;
  // Panels need distinct values to split on, so a number is treated as a set of categories there.
  const type = channel === 'facet' && column.type === 'quantitative' ? 'ordinal' : column.type;
  return setPath(spec, `encoding.${channel}`, { field: column.name, type });
}

type PathDef = { name: string; fieldset: string; render?: string; label: string; path: string };

/** A choice stored at one spec path. Choosing `fallback`, Vega-Lite's own default, removes the key. */
export const pathSelect = (
  def: PathDef & { choices: [string, string][]; fallback: string; type?: 'select' | 'buttonSelector' }
): Control =>
  declared({
    name: def.name,
    fieldset: def.fieldset,
    render: def.render,
    field: {
      type: def.type ?? 'select',
      label: def.label,
      options: options(def.choices),
      dataPath: def.path,
      default: def.fallback,
      omitDefault: true,
    },
  });

/** A free-form number stored at one spec path. Emptying the field removes the key. */
export const pathNumber = (def: PathDef & { placeholder?: string }): Control =>
  declared({
    name: def.name,
    fieldset: def.fieldset,
    render: def.render,
    field: { type: 'number', label: def.label, placeHolderText: def.placeholder, dataPath: def.path },
  });

/** A slider stored at one spec path. At `fallback`, Vega-Lite's own default, the key is removed. */
export const pathSlider = (
  def: PathDef & { min: number; max: number; step: number; fallback: number }
): Control =>
  declared({
    name: def.name,
    fieldset: def.fieldset,
    render: def.render,
    field: {
      type: 'slider',
      label: def.label,
      minValue: def.min,
      maxValue: def.max,
      step: def.step,
      dataPath: def.path,
      default: def.fallback,
      omitDefault: true,
    },
  });

export const pathText = (def: PathDef & { placeholder?: string }): Control =>
  declared({
    name: def.name,
    fieldset: def.fieldset,
    render: def.render,
    field: { type: 'text', label: def.label, placeHolderText: def.placeholder, dataPath: def.path },
  });

export const pathSwitch = (def: PathDef & { fallback: boolean }): Control =>
  declared({
    name: def.name,
    fieldset: def.fieldset,
    render: def.render,
    field: {
      type: 'switch',
      label: def.label,
      dataPath: def.path,
      default: def.fallback,
      omitDefault: true,
    },
  });

const SCALE_TYPES: [string, string][] = [
  ['linear', 'Linear'],
  ['log', 'Log'],
  ['sqrt', 'Sqrt'],
];

// --- The declaration -----------------------------------------------------------------------------

/**
 * Grouping a number into ranges, offered wherever a numeric column sits on x, y or colour.
 *
 * It is offered by what the column is in the data, not by how the spec currently types it, so a
 * number the model turned into categories can still be grouped. An aggregated channel has no
 * column values left to group.
 */
function binControls(channel: 'x' | 'y' | 'color', label: string, numeric: string[]): Control[] {
  const at = `_CONTEXT.encoding.${channel}`;
  const canBin = `${oneOf(`${at}.field`, numeric)} && ${not(`${at}.aggregate`)}`;
  const path = `encoding.${channel}`;
  const name = `bin${channel[0].toUpperCase()}${channel.slice(1)}`;
  return [
    custom({
      name,
      fieldset: 'shape',
      path: () => `${path}.bin`,
      render: canBin,
      field: { type: 'switch', label: `Group ${label} into ranges` },
      read: spec => !!spec.encoding[channel]?.bin,
      write: (spec, value) => {
        if (!value) return setPath(spec, `${path}.bin`, undefined);
        // Ranges need a number, and a binned channel has no continuous scale type or sort of its own.
        let next = setPath(spec, `${path}.type`, 'quantitative');
        next = setPath(next, `${path}.scale.type`, undefined);
        next = setPath(next, `${path}.sort`, undefined);
        return setPath(next, `${path}.bin`, true);
      },
    }),
    custom({
      name: `${name}Step`,
      fieldset: 'shape',
      path: () => `${path}.bin.step`,
      render: `${canBin} && ${at}.bin`,
      field: { type: 'number', label: `${label[0].toUpperCase()}${label.slice(1)} range size`, placeHolderText: 'auto', minValue: 0 },
      read: spec => {
        const bin = spec.encoding[channel]?.bin;
        return (typeof bin === 'object' && bin !== null && bin.step) || null;
      },
      write: (spec, value) =>
        setPath(spec, `${path}.bin`, typeof value === 'number' && value > 0 ? { step: value } : true),
    }),
  ];
}

/**
 * Every chart control the runtime knows. Which ones are visible is decided by the conditions
 * alone, so the panel reshapes itself as the spec changes, whoever changed it.
 *
 * The schema is used only when writing: binding a channel to a column also sets that column's
 * type. What the dropdowns list comes from the `columns` data source, not from here.
 */
export function buildControls(schema: ColumnSchema[]): Control[] {
  const numeric = schema.filter(column => column.type === 'quantitative').map(column => column.name);
  const dates = schema.filter(column => column.type === 'temporal').map(column => column.name);
  const places = geoColumns(schema);
  /** A date column on one axis and a number on the other, however the spec types the date. */
  const dateCategory =
    `(${oneOf(`${X}.field`, dates)} && ${isQuantitative(Y)} && ${not(`${Y}.bin`)})` +
    ` || (${oneOf(`${Y}.field`, dates)} && ${isQuantitative(X)} && ${not(`${X}.bin`)})`;
  const controls: Control[] = [
    // Chart: always present.
    declared({
      name: 'markType',
      fieldset: 'chart',
      field: {
        type: 'buttonSelector',
        label: 'Mark',
        dataPath: 'mark.type',
        options: options([
          ['point', 'Point'],
          ['bar', 'Bar'],
          ['line', 'Line'],
          ['area', 'Area'],
          [HEATMAP_MARK, 'Heatmap'],
          // Offered only when the dataset has a column whose values name places.
          ...(places.length > 0 ? ([[MAP_MARK, 'Map']] as [string, string][]) : []),
          // Offered only when at least two columns can be the stages of a flow.
          ...(canSankey(schema) ? ([[SANKEY_MARK, 'Sankey']] as [string, string][]) : []),
        ]),
      },
    }),
    custom({
      name: 'xField',
      fieldset: 'chart',
      path: () => 'encoding.x.field',
      render: CONDITIONS.hasAxes,
      field: { type: 'select', label: 'X field', dataBindings: columnOptions() },
      read: spec => channelFieldValue(spec.encoding.x),
      write: (spec, value) => bindChannel(spec, 'x', String(value), schema),
    }),
    custom({
      name: 'yField',
      fieldset: 'chart',
      path: () => 'encoding.y.field',
      render: CONDITIONS.hasAxes,
      field: {
        type: 'select',
        label: 'Y field',
        dataBindings: columnOptions([{ value: COUNT, label: 'Count of rows' }]),
      },
      read: spec => channelFieldValue(spec.encoding.y),
      write: (spec, value) => bindChannel(spec, 'y', String(value), schema),
    }),
    custom({
      name: 'colorField',
      fieldset: 'chart',
      path: () => 'encoding.color.field',
      field: {
        type: 'select',
        label: 'Colour by',
        dataBindings: columnOptions([
          { value: NONE, label: 'None' },
          { value: COUNT, label: 'Count of rows' },
        ]),
      },
      read: spec => channelFieldValue(spec.encoding.color),
      write: (spec, value) => {
        const next = bindChannel(spec, 'color', String(value), schema);
        // A heatmap cell covers many rows, so a number it is coloured by has to be summarised.
        const number = next.encoding.color?.field && next.encoding.color.type === 'quantitative';
        const summarised = spec.mark.type === HEATMAP_MARK || spec.mark.type === MAP_MARK;
        return summarised && number ? setPath(next, 'encoding.color.aggregate', 'mean') : next;
      },
    }),
    // Map: only for a dataset with a place column, and only while the chart is a map.
    ...(places.length > 0
      ? [
          custom({
            name: 'mapRegion',
            fieldset: 'chart',
            path: () => 'encoding.detail.field',
            render: CONDITIONS.isMap,
            field: {
              type: 'select',
              label: 'Places from',
              options: places.map(column => ({ value: column.name, label: `${column.name} (${GEO_LABEL[column.geo!]})` })),
            },
            read: spec => spec.encoding.detail?.field ?? places[0].name,
            write: (spec, value) => setPath(spec, 'encoding.detail', { field: String(value), type: 'nominal' }),
          }),
          pathSelect({
            name: 'mapProjection',
            fieldset: 'chart',
            label: 'Projection',
            path: 'projection.type',
            render: CONDITIONS.isMap,
            fallback: NONE,
            choices: [
              [NONE, 'Automatic'],
              ['albersUsa', 'Albers USA'],
              ['equalEarth', 'Equal Earth'],
              ['naturalEarth1', 'Natural Earth'],
              ['mercator', 'Mercator'],
            ],
          }),
        ]
      : []),
    custom({
      name: 'sizeField',
      fieldset: 'chart',
      path: () => 'encoding.size.field',
      render: CONDITIONS.pointLike,
      // Binding point size to a number makes a bubble chart.
      field: {
        type: 'select',
        label: 'Size by',
        dataBindings: columnOptions([{ value: NONE, label: 'None' }]),
      },
      read: spec => channelFieldValue(spec.encoding.size),
      write: (spec, value) => bindChannel(spec, 'size', String(value), schema),
    }),
    custom({
      name: 'facetField',
      fieldset: 'chart',
      path: () => 'encoding.facet.field',
      render: CONDITIONS.hasAxes,
      // One small chart per value of the column, sharing axes.
      field: {
        type: 'select',
        label: 'Panels by',
        dataBindings: columnOptions([{ value: NONE, label: 'None' }]),
      },
      read: spec => channelFieldValue(spec.encoding.facet),
      write: (spec, value) => bindChannel(spec, 'facet', String(value), schema),
    }),
    pathSlider({
      name: 'facetColumns',
      fieldset: 'chart',
      label: 'Panels per row',
      path: 'encoding.facet.columns',
      min: 1,
      max: 6,
      step: 1,
      fallback: DEFAULT_FACET_COLUMNS,
      render: CONDITIONS.faceted,
    }),

    // Data shaping: depends on what the axes hold.
    custom({
      name: 'aggregate',
      fieldset: 'shape',
      path: spec => `encoding.${measureChannel(spec)}.aggregate`,
      render: CONDITIONS.canAggregate,
      field: {
        type: 'select',
        label: 'Aggregate',
        options: options([
          [NONE, 'None'],
          ['mean', 'Mean'],
          ['median', 'Median'],
          ['sum', 'Sum'],
          ['min', 'Min'],
          ['max', 'Max'],
          ['count', 'Count'],
        ]),
      },
      read: spec => spec.encoding[measureChannel(spec)]?.aggregate ?? NONE,
      write: (spec, value) => {
        const channel = measureChannel(spec);
        // A count of rows has no column to take a mean or a sum of; only a count fits it.
        if (!spec.encoding[channel]?.field && value !== 'count') return spec;
        // A band always measures something: "None" on a Sankey falls back to a sum.
        if (channel === 'size' && value === NONE) return setPath(spec, 'encoding.size.aggregate', 'sum');
        return setPath(spec, `encoding.${channel}.aggregate`, value === NONE ? undefined : value);
      },
    }),
    pathSelect({
      name: 'timeUnit',
      fieldset: 'shape',
      label: 'Time granularity',
      path: 'encoding.x.timeUnit',
      // By the column, not the spec's type: a date sorted by value is typed as ordered categories.
      render: `${CONDITIONS.xTemporal} || ${oneOf(`${X}.field`, dates)}`,
      fallback: NONE,
      choices: [
        [NONE, 'Exact date'],
        ['year', 'Year'],
        ['yearquarter', 'Quarter'],
        ['yearmonth', 'Month'],
        ['yearweek', 'Week'],
        ['month', 'Month of year'],
        ['day', 'Day of week'],
      ],
    }),
    custom({
      name: 'sort',
      fieldset: 'shape',
      path: spec => `encoding.${categoryAxis(spec)}.sort`,
      render: `(${CONDITIONS.canSort}) && ${not(dateCategory)}`,
      field: {
        type: 'select',
        label: 'Sort',
        options: options([
          [NONE, 'Default order'],
          ['value-desc', 'Largest first'],
          ['value-asc', 'Smallest first'],
          ['name-desc', 'Name, Z to A'],
        ]),
      },
      // Vega-Lite orders a category axis by the other axis with "x" / "-x" (or "y" / "-y").
      read: spec => {
        const sort = spec.encoding[categoryAxis(spec)]?.sort;
        const measure = measureAxis(spec);
        if (sort === `-${measure}`) return 'value-desc';
        if (sort === measure) return 'value-asc';
        if (sort === 'descending') return 'name-desc';
        return NONE;
      },
      write: (spec, value) => {
        const measure = measureAxis(spec);
        const sort =
          value === 'value-desc'
            ? `-${measure}`
            : value === 'value-asc'
              ? measure
              : value === 'name-desc'
                ? 'descending'
                : undefined;
        return setPath(spec, `encoding.${categoryAxis(spec)}.sort`, sort);
      },
    }),
    custom({
      name: 'tooltip',
      fieldset: 'tooltip',
      path: () => 'mark.tooltip',
      field: {
        type: 'select',
        label: 'Show on hover',
        options: options([
          ['encoding', 'Values on the chart'],
          ['data', 'All columns'],
          ['off', 'Nothing'],
        ]),
      },
      // The app shows the charted values by default, so that choice is stored as no key at all.
      read: spec => {
        const tooltip = spec.mark.tooltip;
        if (tooltip === false || tooltip === null) return 'off';
        if (typeof tooltip === 'object' && (tooltip as { content?: string }).content === 'data') return 'data';
        return 'encoding';
      },
      write: (spec, value) =>
        setPath(spec, 'mark.tooltip', value === 'off' ? false : value === 'data' ? { content: 'data' } : undefined),
    }),
    custom({
      name: 'sortDate',
      fieldset: 'shape',
      path: spec => `encoding.${categoryAxis(spec)}.sort`,
      render: dateCategory,
      // Dates have one meaningful order, so the only choice is which end comes first.
      field: {
        type: 'select',
        label: 'Sort',
        options: options([
          [NONE, 'Oldest first'],
          ['newest', 'Newest first'],
        ]),
      },
      read: spec => (spec.encoding[categoryAxis(spec)]?.sort === 'descending' ? 'newest' : NONE),
      write: (spec, value) => {
        const axis = categoryAxis(spec);
        // Also puts a date the model typed as categories back on a time axis.
        const typed = setPath(spec, `encoding.${axis}.type`, 'temporal');
        return setPath(typed, `encoding.${axis}.sort`, value === 'newest' ? 'descending' : undefined);
      },
    }),
    ...binControls('x', 'X', numeric),
    ...binControls('y', 'Y', numeric),
    ...binControls('color', 'colour', numeric),
    custom({
      name: 'stack',
      fieldset: 'shape',
      path: spec => `encoding.${measureAxis(spec)}.stack`,
      render: CONDITIONS.canStack,
      field: {
        type: 'buttonSelector',
        label: 'Stack',
        options: options([
          ['zero', 'Stacked'],
          ['normalize', '100%'],
          ['off', 'Overlaid'],
        ]),
      },
      read: spec => {
        const stack = spec.encoding[measureAxis(spec)]?.stack;
        if (stack === null || stack === false) return 'off';
        return stack === 'normalize' ? 'normalize' : 'zero';
      },
      write: (spec, value) =>
        setPath(
          spec,
          `encoding.${measureAxis(spec)}.stack`,
          value === 'zero' ? undefined : value === 'off' ? null : value
        ),
    }),

    // Mark options: depend on the mark type.
    pathSlider({
      name: 'opacity',
      fieldset: 'mark',
      label: 'Opacity',
      path: 'mark.opacity',
      min: 0.05,
      max: 1,
      step: 0.05,
      fallback: 1,
    }),
    pathSlider({
      name: 'size',
      fieldset: 'mark',
      label: 'Point size',
      path: 'mark.size',
      // Vega-Lite's size is the mark's area in square pixels; 30 is its default for points.
      min: 10,
      max: 300,
      step: 10,
      fallback: 30,
      // With size bound to a column, the data sets each point's size.
      render: CONDITIONS.sizeUnbound,
    }),
    pathSwitch({
      name: 'filled',
      fieldset: 'mark',
      label: 'Filled points',
      path: 'mark.filled',
      fallback: false,
      render: CONDITIONS.isPoint,
    }),
    pathSelect({
      name: 'interpolate',
      fieldset: 'mark',
      label: 'Interpolate',
      path: 'mark.interpolate',
      render: CONDITIONS.lineLike,
      fallback: 'linear',
      choices: [
        ['linear', 'Linear'],
        ['monotone', 'Smooth'],
        ['step', 'Step'],
        ['basis', 'Basis'],
      ],
    }),
    pathSwitch({
      name: 'linePoints',
      fieldset: 'mark',
      label: 'Show points',
      path: 'mark.point',
      fallback: false,
      render: CONDITIONS.isLine,
    }),

    // Axes.
    pathText({ name: 'xTitle', fieldset: 'axes', label: 'X axis label', path: 'encoding.x.title', placeholder: 'from field' }),
    pathSelect({
      name: 'xScale',
      fieldset: 'axes',
      label: 'X scale',
      path: 'encoding.x.scale.type',
      type: 'buttonSelector',
      render: CONDITIONS.xContinuousScale,
      fallback: 'linear',
      choices: SCALE_TYPES,
    }),
    // Vega-Lite starts a number axis at zero unless told not to; ticked, the axis spans only the values drawn.
    custom({
      name: 'fitX',
      fieldset: 'axes',
      path: () => 'encoding.x.scale.zero',
      render: CONDITIONS.xContinuousScale,
      field: { type: 'switch', label: 'Fit X axis to the data' },
      read: spec => spec.encoding.x?.scale?.zero === false,
      write: (spec, value) => setPath(spec, 'encoding.x.scale.zero', value === true ? false : undefined),
    }),
    pathSelect({
      name: 'xAxisPosition',
      fieldset: 'axes',
      label: 'X axis position',
      path: 'encoding.x.axis.orient',
      render: CONDITIONS.hasX,
      fallback: NONE,
      // Automatic is the bottom, except on a tall scrolling chart, where the top is in view first.
      choices: [
        [NONE, 'Automatic'],
        ['bottom', 'Bottom'],
        ['top', 'Top'],
      ],
    }),
    pathText({ name: 'yTitle', fieldset: 'axes', label: 'Y axis label', path: 'encoding.y.title', placeholder: 'from field' }),
    pathSelect({
      name: 'yScale',
      fieldset: 'axes',
      label: 'Y scale',
      path: 'encoding.y.scale.type',
      type: 'buttonSelector',
      render: CONDITIONS.yQuantitative,
      fallback: 'linear',
      choices: SCALE_TYPES,
    }),
    // Vega-Lite starts a number axis at zero unless told not to; ticked, the axis spans only the values drawn.
    custom({
      name: 'fitY',
      fieldset: 'axes',
      path: () => 'encoding.y.scale.zero',
      render: CONDITIONS.yQuantitative,
      field: { type: 'switch', label: 'Fit Y axis to the data' },
      read: spec => spec.encoding.y?.scale?.zero === false,
      write: (spec, value) => setPath(spec, 'encoding.y.scale.zero', value === true ? false : undefined),
    }),
    pathSelect({
      name: 'yAxisPosition',
      fieldset: 'axes',
      label: 'Y axis position',
      path: 'encoding.y.axis.orient',
      render: CONDITIONS.hasY,
      fallback: 'left',
      choices: [
        ['left', 'Left'],
        ['right', 'Right'],
      ],
    }),
    pathNumber({
      name: 'yMin',
      fieldset: 'axes',
      label: 'Y min',
      path: 'encoding.y.scale.domainMin',
      placeholder: 'auto',
      render: CONDITIONS.yQuantitative,
    }),
    pathNumber({
      name: 'yMax',
      fieldset: 'axes',
      label: 'Y max',
      path: 'encoding.y.scale.domainMax',
      placeholder: 'auto',
      render: CONDITIONS.yQuantitative,
    }),

    // Appearance.
    pathText({ name: 'title', fieldset: 'look', label: 'Title', path: 'title', placeholder: 'Untitled chart' }),
    pathSelect({
      name: 'colorScheme',
      fieldset: 'look',
      label: 'Colour scheme',
      path: 'encoding.color.scale.scheme',
      render: CONDITIONS.colorBound,
      fallback: NONE,
      choices: [
        [NONE, 'Default'],
        ['tableau10', 'Tableau'],
        ['set2', 'Set 2'],
        ['dark2', 'Dark 2'],
        ['category10', 'Category 10'],
        ['viridis', 'Viridis'],
        ['blues', 'Blues'],
      ],
    }),
    pathSelect({
      name: 'markColor',
      fieldset: 'look',
      label: 'Colour',
      path: 'mark.color',
      render: CONDITIONS.colorUnbound,
      fallback: NONE,
      choices: [
        [NONE, 'Default'],
        ['#2563EB', 'Blue'],
        ['#0D9488', 'Teal'],
        ['#F59E0B', 'Amber'],
        ['#7C3AED', 'Violet'],
        ['#44403C', 'Graphite'],
      ],
    }),
    custom({
      name: 'legend',
      fieldset: 'look',
      path: () => 'config.legend',
      render: CONDITIONS.hasLegend,
      field: {
        type: 'select',
        label: 'Legend',
        options: options([
          ['right', 'Right'],
          ['bottom', 'Bottom'],
          ['top', 'Top'],
          ['left', 'Left'],
          // The corner positions sit inside the plot, which leaves the chart its full width.
          ['top-left', 'Inside, top left'],
          ['top-right', 'Inside, top right'],
          ['bottom-left', 'Inside, bottom left'],
          ['bottom-right', 'Inside, bottom right'],
          ['hidden', 'Hidden'],
        ]),
      },
      read: spec => {
        if (getPath(spec, 'config.legend.disable')) return 'hidden';
        return (getPath(spec, 'config.legend.orient') as string | undefined) ?? 'right';
      },
      write: (spec, value) => {
        if (value === 'hidden') return setPath(spec, 'config.legend', { disable: true });
        return setPath(spec, 'config.legend', value === 'right' ? undefined : { orient: value });
      },
    }),
  ];
  // A Sankey brings its own controls and silences the rest while it is on screen.
  return [...exceptOnSankey(controls), ...sankeyControls(schema)];
}

/** Whether a field value coming back from the form differs from what the spec already says. */
export const differs = (a: ParamValue, b: ParamValue) => String(a ?? '') !== String(b ?? '');

/**
 * Which controls did the user just change? Compares what each control reads from the two specs.
 * A change to one control can alter what others read (binding X to a new column drops its bin),
 * so the control whose `write` alone reproduces the new spec is reported as the edit; the rest are
 * consequences of it.
 */
export function editedControlPaths(controls: Control[], before: Spec, after: Spec): string[] {
  const changed = controls.filter(c => differs(c.read(before), c.read(after)));
  const afterJson = JSON.stringify(after);
  const cause = changed.find(c => JSON.stringify(c.write(before, c.read(after))) === afterJson);
  return (cause ? [cause] : changed).map(c => c.path(after));
}

/** Paths of every control that reads differently between two specs. Used to mark what the model changed. */
export function changedControlPaths(controls: Control[], before: Spec, after: Spec): string[] {
  return controls.filter(c => differs(c.read(before), c.read(after))).map(c => c.path(after));
}

const SUMMARISING_MARKS = ['bar', 'line', 'area'];
const isDiscreteAxis = (channel: ChannelDef | undefined) =>
  !!channel && (!!channel.bin || ['nominal', 'ordinal', 'temporal'].includes(channel.type ?? ''));

/**
 * Give a bar, line or area chart a Sum when a hand edit leaves its number without an aggregate.
 *
 * Without one, Vega-Lite stacks or overdraws every row that shares a category, which looks like a
 * sum but reads as "None" in the Aggregate control. Sum says what is being drawn.
 *
 * It applies only at the moment the chart takes that shape: on switching to one of these marks, or
 * on putting a different column on either axis. Choosing "None" afterwards is respected.
 */
export function withDefaultAggregate(before: Spec, after: Spec): Spec {
  if (!SUMMARISING_MARKS.includes(after.mark.type)) return after;
  const measure = measureAxis(after);
  const category = measure === 'y' ? 'x' : 'y';
  const number = after.encoding[measure];
  if (!number?.field || number.type !== 'quantitative' || number.aggregate || number.bin) return after;
  if (!isDiscreteAxis(after.encoding[category])) return after;

  const reshaped =
    before.mark.type !== after.mark.type ||
    before.encoding.x?.field !== after.encoding.x?.field ||
    before.encoding.y?.field !== after.encoding.y?.field ||
    !!before.encoding.x?.bin !== !!after.encoding.x?.bin ||
    !!before.encoding.y?.bin !== !!after.encoding.y?.bin;
  return reshaped ? setPath(after, `encoding.${measure}.aggregate`, 'sum') : after;
}
