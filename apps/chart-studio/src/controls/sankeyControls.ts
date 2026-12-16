import { getDataPath as getPath, setDataPath as setPath } from '@mito-forms/core';
import type { ColumnSchema } from '../data/schema';
import { DEFAULT_VALUES_PER_STAGE, MAX_STAGES, SANKEY_MARK, stageColumns, stagesOf } from '../spec/sankey';
import type { Spec } from '../spec/spec';
import { custom, declared, NONE, pathSelect, pathSlider, pathSwitch, type Control } from './controls';

const IS_SANKEY = `_CONTEXT.mark.type == '${SANKEY_MARK}'`;
const NOT_SANKEY = `_CONTEXT.mark.type != '${SANKEY_MARK}'`;
const COUNT = '__count__';

/** Controls that still mean something on a Sankey; every other one is hidden while the chart is one. */
const ON_SANKEY = new Set(['markType', 'title']);

/**
 * A Sankey has no axes, no colour column and no size legend, so the controls for those would edit
 * keys it never reads. This hides them while the chart is a Sankey, whatever else they depend on.
 */
export const exceptOnSankey = (controls: Control[]): Control[] =>
  controls.map(control =>
    ON_SANKEY.has(control.name) || control.name.startsWith('sankey')
      ? control
      : { ...control, render: control.render ? `(${control.render}) && ${NOT_SANKEY}` : NOT_SANKEY }
  );

/**
 * The Sankey's own controls: its stages, what a band's thickness measures, and how it is drawn.
 * Empty for a dataset with fewer than two columns that can be a stage, which is never offered one.
 */
export function sankeyControls(schema: ColumnSchema[]): Control[] {
  const columns = stageColumns(schema).map(column => column.name);
  if (columns.length < 2) return [];
  const numbers = schema.filter(column => column.type === 'quantitative').map(column => column.name);

  const stage = (index: number): Control =>
    custom({
      name: `sankeyStage${index + 1}`,
      fieldset: 'chart',
      path: () => `mark.stages.${index}`,
      // A further stage is offered once the one before it is set.
      render: index < 2 ? IS_SANKEY : `${IS_SANKEY} && _CONTEXT.mark.stages[${index - 1}]`,
      field: {
        type: 'select',
        label: `Stage ${index + 1}`,
        options: [
          ...(index < 2 ? [] : [{ value: NONE, label: 'None' }]),
          ...columns.map(name => ({ value: name, label: name })),
        ],
      },
      read: spec => stagesOf(spec)[index] ?? (index < 2 ? columns[index] : NONE),
      write: (spec, value) => {
        const stages = stagesOf(spec);
        const chosen = String(value);
        // None takes out this stage alone; the ones after it move up.
        if (chosen === NONE) return setPath(spec, 'mark.stages', stages.filter((_, at) => at !== index || at < 2));
        // A column is a stage once: choosing one already in use swaps the two.
        const held = stages.indexOf(chosen);
        const next = [...stages];
        if (held >= 0 && held !== index && next[index] !== undefined) next[held] = next[index];
        else if (held >= 0 && held !== index) next.splice(held, 1);
        next[Math.min(index, next.length)] = chosen;
        return setPath(spec, 'mark.stages', next.slice(0, MAX_STAGES));
      },
    });

  return [
    ...Array.from({ length: MAX_STAGES }, (_, index) => stage(index)),
    custom({
      name: 'sankeyMeasure',
      fieldset: 'chart',
      path: () => 'encoding.size',
      render: IS_SANKEY,
      field: {
        type: 'select',
        label: 'Band size',
        options: [{ value: COUNT, label: 'Count of rows' }, ...numbers.map(name => ({ value: name, label: name }))],
      },
      read: spec => spec.encoding.size?.field ?? COUNT,
      write: (spec, value) => {
        if (value === COUNT) return setPath(spec, 'encoding.size', { aggregate: 'count', type: 'quantitative' });
        // How the column is summarised is the Aggregate control's; a newly chosen column starts as a sum.
        const held = spec.encoding.size?.field ? spec.encoding.size.aggregate : undefined;
        return setPath(spec, 'encoding.size', { field: String(value), aggregate: held ?? 'sum', type: 'quantitative' });
      },
    }),
    // How the band size column is summarised over the rows on a path. Beside the column it belongs to.
    custom({
      name: 'sankeyAggregate',
      fieldset: 'chart',
      path: () => 'encoding.size.aggregate',
      render: `${IS_SANKEY} && _CONTEXT.encoding.size.field`,
      field: {
        type: 'select',
        label: 'Aggregate',
        options: [
          { value: 'sum', label: 'Sum' },
          { value: 'mean', label: 'Mean' },
          { value: 'median', label: 'Median' },
          { value: 'min', label: 'Min' },
          { value: 'max', label: 'Max' },
        ],
      },
      read: spec => spec.encoding.size?.aggregate ?? 'sum',
      write: (spec, value) => (spec.encoding.size?.field ? setPath(spec, 'encoding.size.aggregate', String(value)) : spec),
    }),
    declared({
      name: 'sankeyMaxPerStage',
      fieldset: 'chart',
      render: IS_SANKEY,
      // Not about the band size: how much of each stage is shown.
      dividerBefore: true,
      field: {
        type: 'slider',
        label: 'Values per stage',
        minValue: 2,
        maxValue: 30,
        step: 1,
        dataPath: 'mark.maxPerStage',
        default: DEFAULT_VALUES_PER_STAGE,
        omitDefault: true,
      },
    }),
    pathSelect({
      name: 'sankeyColorBy',
      fieldset: 'look',
      label: 'Colour bands by',
      path: 'mark.colorBy',
      type: 'buttonSelector',
      render: IS_SANKEY,
      fallback: 'source',
      choices: [
        ['source', 'Source'],
        ['target', 'Target'],
      ],
    }),
    custom({
      name: 'sankeyScheme',
      fieldset: 'look',
      path: () => 'config.range.category',
      render: IS_SANKEY,
      field: {
        type: 'select',
        label: 'Colour scheme',
        options: [
          { value: NONE, label: 'Default' },
          { value: 'tableau10', label: 'Tableau' },
          { value: 'set2', label: 'Set 2' },
          { value: 'dark2', label: 'Dark 2' },
          { value: 'category10', label: 'Category 10' },
          { value: 'pastel1', label: 'Pastel' },
        ],
      },
      read: (spec: Spec) => (getPath(spec, 'config.range.category.scheme') as string | undefined) ?? NONE,
      write: (spec, value) => setPath(spec, 'config.range.category', value === NONE ? undefined : { scheme: String(value) }),
    }),
    pathSlider({ name: 'sankeyOpacity', fieldset: 'mark', label: 'Band opacity', path: 'mark.opacity', min: 0.1, max: 1, step: 0.05, fallback: 0.45, render: IS_SANKEY }),
    pathSwitch({ name: 'sankeyLabels', fieldset: 'mark', label: 'Labels', path: 'mark.labels', fallback: true, render: IS_SANKEY }),
    pathSlider({ name: 'sankeyNodeWidth', fieldset: 'mark', label: 'Node width', path: 'mark.nodeWidth', min: 4, max: 40, step: 1, fallback: 14, render: IS_SANKEY }),
    pathSlider({ name: 'sankeyNodePadding', fieldset: 'mark', label: 'Node spacing', path: 'mark.nodePadding', min: 2, max: 40, step: 1, fallback: 12, render: IS_SANKEY }),
  ];
}
