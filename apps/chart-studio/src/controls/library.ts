import { getDataPath as getPath, setDataPath as setPath } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import {
  CONDITIONS,
  custom,
  declared,
  isQuantitative,
  NONE,
  oneOf,
  options,
  pathNumber,
  pathSelect,
  pathSlider,
  pathSwitch,
  pathText,
  type Control,
} from './controls';
import type { Element } from './panelBaseline';
import { exceptOnSankey } from './sankeyControls';

/**
 * Options the full editor does not carry, ready for the contextual editor to use by name. Like the full
 * editor's own controls, each is authored once: a label, an input, a place in the spec and a
 * condition. The model chooses among them; it does not design them.
 *
 * `fieldset` holds the element the option belongs to, which is where the app's own baseline
 * editor puts it.
 */

const NUMBER_FORMATS: [string, string][] = [
  [NONE, 'Default'],
  [',.0f', '1,234'],
  [',.2f', '1,234.56'],
  ['.2s', '1.2k'],
  ['.0%', '12%'],
  ['$,.0f', '$1,234'],
];

const DATE_FORMATS: [string, string][] = [
  [NONE, 'Default'],
  ['%Y', '2024'],
  ['%b %Y', 'Mar 2024'],
  ['%b %d', 'Mar 05'],
  ['%Y-%m-%d', '2024-03-05'],
];

/** A choice between named values that are not strings in the spec (numbers, booleans, arrays). */
function mappedChoice(def: {
  name: string;
  element: Element;
  label: string;
  path: string;
  render?: string;
  type?: 'select' | 'buttonSelector';
  /** [option value, label, what the spec holds]; `undefined` removes the key. */
  choices: [string, string, unknown][];
}): Control {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return custom({
    name: def.name,
    fieldset: def.element,
    path: () => def.path,
    render: def.render,
    field: {
      type: def.type ?? 'select',
      label: def.label,
      options: options(def.choices.map(([value, label]) => [value, label])),
    },
    read: (spec: Spec) => {
      const held = getPath(spec, def.path);
      return (def.choices.find(([, , value]) => same(value, held)) ?? def.choices[0])[0];
    },
    write: (spec: Spec, value) =>
      setPath(spec, def.path, def.choices.find(([option]) => option === value)?.[2]),
  });
}

function axisOptions(ch: 'x' | 'y'): Control[] {
  const C = ch.toUpperCase();
  const at = `_CONTEXT.encoding.${ch}`;
  const has = `${at}.field || ${at}.aggregate`;
  const numeric = `${isQuantitative(at)}`;
  const continuous = `${numeric} && !(${at}.bin)`;
  const base = `encoding.${ch}`;
  return [
    mappedChoice({
      name: `${ch}LabelAngle`,
      element: ch,
      label: 'Label angle',
      path: `${base}.axis.labelAngle`,
      render: has,
      choices: [
        ['auto', 'Automatic', undefined],
        ['0', 'Horizontal', 0],
        ['-45', 'Slanted', -45],
        ['-90', 'Vertical', -90],
      ],
    }),
    pathSelect({
      name: `${ch}Format`,
      fieldset: ch,
      label: 'Number format',
      path: `${base}.axis.format`,
      render: numeric,
      fallback: NONE,
      choices: NUMBER_FORMATS,
    }),
    pathNumber({
      name: `${ch}TickCount`,
      fieldset: ch,
      label: 'Tick count',
      path: `${base}.axis.tickCount`,
      placeholder: 'auto',
      render: `${numeric} || ${at}.type == 'temporal'`,
    }),
    mappedChoice({
      name: `${ch}Grid`,
      element: ch,
      label: 'Grid lines',
      path: `${base}.axis.grid`,
      render: has,
      type: 'buttonSelector',
      choices: [
        ['auto', 'Auto', undefined],
        ['on', 'On', true],
        ['off', 'Off', false],
      ],
    }),
    pathSwitch({
      name: `${ch}Labels`,
      fieldset: ch,
      label: 'Show tick labels',
      path: `${base}.axis.labels`,
      fallback: true,
      render: has,
    }),
    pathSwitch({
      name: `${ch}Reverse`,
      fieldset: ch,
      label: `Reverse ${C} axis`,
      path: `${base}.scale.reverse`,
      fallback: false,
      render: has,
    }),
    ...(ch === 'x'
      ? [
          pathNumber({ name: 'xMin', fieldset: 'x', label: 'X min', path: `${base}.scale.domainMin`, placeholder: 'auto', render: continuous }),
          pathNumber({ name: 'xMax', fieldset: 'x', label: 'X max', path: `${base}.scale.domainMax`, placeholder: 'auto', render: continuous }),
          pathSelect({
            name: 'xDateFormat',
            fieldset: 'x',
            label: 'Date format',
            path: `${base}.axis.format`,
            render: CONDITIONS.xTemporal,
            fallback: NONE,
            choices: DATE_FORMATS,
          }),
        ]
      : []),
  ];
}

/** Every library option. The names are what the model writes in `use`. */
export function buildLibrary(): Control[] {
  const SIZE = '_CONTEXT.encoding.size';
  // Size is drawn only by point marks, whatever the spec still holds from an earlier chart.
  const sizeBound = `${CONDITIONS.pointLike} && ${SIZE}.field`;
  const sizeNumeric = `${sizeBound} && ${isQuantitative(SIZE)}`;
  const COLOR = '_CONTEXT.encoding.color';
  const MARK = '_CONTEXT.mark.type';
  return [
    ...axisOptions('x'),
    ...axisOptions('y'),

    // Size: how a bubble chart turns a number into an area.
    declared({
      name: 'sizeRangeMin',
      fieldset: 'size',
      render: sizeNumeric,
      // Sizes are areas in square pixels, as everywhere in Vega-Lite.
      field: { type: 'slider', label: 'Smallest bubble', minValue: 0, maxValue: 400, step: 10, dataPath: 'encoding.size.scale.rangeMin', default: 10 },
    }),
    declared({
      name: 'sizeRangeMax',
      fieldset: 'size',
      render: sizeNumeric,
      field: { type: 'slider', label: 'Largest bubble', minValue: 50, maxValue: 3000, step: 50, dataPath: 'encoding.size.scale.rangeMax', default: 350 },
    }),
    custom({
      name: 'sizeGrowth',
      fieldset: 'size',
      path: () => 'encoding.size.scale.type',
      render: sizeNumeric,
      field: {
        type: 'select',
        label: 'Size grows',
        options: options([
          ['linear', 'In step with the value'],
          ['sqrt', 'Slower (square root)'],
          ['pow', 'Faster (squared)'],
        ]),
      },
      read: spec => {
        const type = getPath(spec, 'encoding.size.scale.type');
        return type === 'sqrt' || type === 'pow' ? type : 'linear';
      },
      write: (spec, value) => {
        const next = setPath(spec, 'encoding.size.scale.exponent', value === 'pow' ? 2 : undefined);
        return setPath(next, 'encoding.size.scale.type', value === 'linear' ? undefined : value);
      },
    }),
    pathText({ name: 'sizeLegendTitle', fieldset: 'size', label: 'Legend title', path: 'encoding.size.legend.title', placeholder: 'from field', render: sizeBound }),
    pathSelect({
      name: 'sizeLegendFormat',
      fieldset: 'size',
      label: 'Legend numbers',
      path: 'encoding.size.legend.format',
      render: sizeNumeric,
      fallback: NONE,
      choices: NUMBER_FORMATS,
    }),

    // Colour.
    pathText({ name: 'colorLegendTitle', fieldset: 'color', label: 'Legend title', path: 'encoding.color.legend.title', placeholder: 'from field', render: CONDITIONS.colorBound }),
    pathSelect({
      name: 'colorLegendFormat',
      fieldset: 'color',
      label: 'Legend numbers',
      path: 'encoding.color.legend.format',
      render: `${isQuantitative(COLOR)}`,
      fallback: NONE,
      choices: NUMBER_FORMATS,
    }),
    pathSwitch({ name: 'colorReverse', fieldset: 'color', label: 'Reverse colours', path: 'encoding.color.scale.reverse', fallback: false, render: CONDITIONS.colorBound }),

    // Map.
    declared({
      name: 'mapBorder',
      fieldset: 'map',
      render: CONDITIONS.isMap,
      field: { type: 'slider', label: 'Border width', minValue: 0, maxValue: 3, step: 0.25, dataPath: 'mark.strokeWidth', default: 0.5 },
    }),

    // Marks.
    pathSelect({
      name: 'pointShape',
      fieldset: 'marks',
      label: 'Shape',
      path: 'mark.shape',
      render: CONDITIONS.pointLike,
      fallback: 'circle',
      choices: [
        ['circle', 'Circle'],
        ['square', 'Square'],
        ['diamond', 'Diamond'],
        ['cross', 'Cross'],
        ['triangle-up', 'Triangle'],
      ],
    }),
    declared({
      name: 'strokeWidth',
      fieldset: 'marks',
      render: oneOf(MARK, ['point', 'line']),
      field: { type: 'slider', label: 'Line width', minValue: 0.5, maxValue: 8, step: 0.5, dataPath: 'mark.strokeWidth', default: 2 },
    }),
    mappedChoice({
      name: 'lineDash',
      element: 'marks',
      label: 'Line style',
      path: 'mark.strokeDash',
      render: CONDITIONS.isLine,
      type: 'buttonSelector',
      choices: [
        ['solid', 'Solid', undefined],
        ['dashed', 'Dash', [6, 4]],
        ['dotted', 'Dot', [2, 2]],
      ],
    }),
    pathSlider({ name: 'cornerRadius', fieldset: 'marks', label: 'Rounded ends', path: 'mark.cornerRadiusEnd', min: 0, max: 12, step: 1, fallback: 0, render: `${MARK} == 'bar'` }),
    declared({
      name: 'barSpacing',
      fieldset: 'marks',
      render: `${MARK} == 'bar'`,
      field: { type: 'slider', label: 'Bar spacing', minValue: 0, maxValue: 0.9, step: 0.05, dataPath: 'config.scale.bandPaddingInner', default: 0.1 },
    }),
  ];
}

/** Where each element's library options sit in the Full editor. */
const FULL_SECTION: Record<string, string> = { x: 'xAxis', y: 'yAxis', color: 'look', size: 'size', marks: 'mark', map: 'mark' };

/**
 * The Full editor's controls: the built-in ones and every library option, so that it never offers
 * less than the contextual editor can. The axis options are told apart by their section, so the one
 * "Axes" section becomes one per axis.
 */
export function fullEditorControls(builtIn: Control[]): Control[] {
  const placed = builtIn.map(control =>
    control.fieldset === 'axes' ? { ...control, fieldset: /^y|Y$/.test(control.name) ? 'yAxis' : 'xAxis' } : control
  );
  const library = exceptOnSankey(buildLibrary()).map(control => ({ ...control, fieldset: FULL_SECTION[control.fieldset] ?? control.fieldset }));
  return [...placed, ...library];
}
