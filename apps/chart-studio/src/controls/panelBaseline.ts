import type { Spec } from '../spec/spec';

/**
 * The parts of a chart the contextual editor is organised by. One group per element the chart has,
 * except `other`, which the model may use for a group of its own naming.
 */
export const ELEMENTS = ['chart', 'map', 'flow', 'x', 'y', 'color', 'size', 'marks', 'other'] as const;
export type Element = (typeof ELEMENTS)[number];

const MARK_TITLES: Record<string, string> = {
  point: 'Points',
  circle: 'Points',
  bar: 'Bars',
  line: 'Line',
  area: 'Area',
  rect: 'Heatmap cells',
  geoshape: 'Regions',
  sankey: 'Bands and nodes',
};

/** What a group is called: the element, and the column it is bound to where it has one. */
export function elementTitle(element: Element, spec: Spec): string {
  const bound = (channel: string) => {
    const def = spec.encoding[channel];
    const name = def?.field ?? (def?.aggregate === 'count' ? 'Count of rows' : undefined);
    return name ? ` · ${name}` : '';
  };
  switch (element) {
    case 'chart':
      return 'Chart';
    case 'map':
      return `Map${bound('detail')}`;
    case 'flow': {
      const stages = Array.isArray(spec.mark.stages) ? spec.mark.stages : [];
      return stages.length > 0 ? `Flow · ${stages.join(' → ')}` : 'Flow';
    }
    case 'x':
      return `X axis${bound('x')}`;
    case 'y':
      return `Y axis${bound('y')}`;
    case 'color':
      return `Colour${bound('color')}`;
    case 'size':
      return `Size${bound('size')}`;
    case 'marks':
      return MARK_TITLES[spec.mark.type] ?? 'Marks';
    case 'other':
      return 'More';
  }
}

/** The axis holding the number being measured, as the aggregate and stack controls see it. */
function measureAxis(spec: Spec): 'x' | 'y' {
  const { x, y } = spec.encoding;
  if (x?.aggregate && !y?.aggregate) return 'x';
  if (y?.type === 'quantitative' && !y.bin) return 'y';
  if (x?.type === 'quantitative' && !x.bin) return 'x';
  return 'y';
}

const axisRows = (ch: 'x' | 'y', spec: Spec): string[] => {
  const C = ch.toUpperCase();
  const measure = measureAxis(spec) === ch;
  return [
    `${ch}Field`,
    ...(measure ? ['aggregate', 'stack'] : ['sort', 'sortDate']),
    ...(ch === 'x' ? ['timeUnit'] : []),
    `bin${C}`,
    `bin${C}Step`,
    `${ch}Title`,
    `${ch}Scale`,
    `fit${C}`,
    `${ch}Min`,
    `${ch}Max`,
    `${ch}Reverse`,
    `${ch}AxisPosition`,
    `${ch}LabelAngle`,
    `${ch}Format`,
    ...(ch === 'x' ? ['xDateFormat'] : []),
    `${ch}TickCount`,
    `${ch}Grid`,
    `${ch}Labels`,
  ];
};

export type BaselineGroup = { element: Element; rows: string[] };

/**
 * The contextual editor the app builds by itself, by rule, for whatever chart is on screen: one group
 * per element, each with every option that element has. It stands in when the chart changed and
 * the model said nothing about the editor. Rows that do not apply hide through their conditions.
 */
export function baselineGroups(spec: Spec): BaselineGroup[] {
  const mark = spec.mark.type;
  const pointLike = mark === 'point' || mark === 'circle';
  if (mark === 'geoshape') {
    // A map has no axes: the places and the number they are shaded by are all there is.
    return [
      { element: 'chart', rows: ['markType', 'title', 'tooltip'] },
      { element: 'map', rows: ['mapRegion', 'mapProjection', 'mapBorder'] },
      {
        element: 'color',
        rows: ['colorField', 'aggregate', 'colorScheme', 'colorReverse', 'colorLegendTitle', 'colorLegendFormat', 'legend'],
      },
      { element: 'marks', rows: ['opacity'] },
    ];
  }
  if (mark === 'sankey') {
    // A Sankey has no axes either: its stages and what a band measures are the chart.
    return [
      { element: 'chart', rows: ['markType', 'title'] },
      {
        element: 'flow',
        rows: ['sankeyStage1', 'sankeyStage2', 'sankeyStage3', 'sankeyStage4', 'sankeyMeasure', 'sankeyAggregate', 'sankeyMaxPerStage'],
      },
      { element: 'color', rows: ['sankeyColorBy', 'sankeyScheme'] },
      { element: 'marks', rows: ['sankeyOpacity', 'sankeyLabels', 'sankeyNodeWidth', 'sankeyNodePadding'] },
    ];
  }
  const groups: BaselineGroup[] = [
    { element: 'chart', rows: ['markType', 'title', 'facetField', 'facetColumns', 'tooltip'] },
    { element: 'x', rows: axisRows('x', spec) },
    { element: 'y', rows: axisRows('y', spec) },
    {
      element: 'color',
      rows: [
        'colorField',
        ...(mark === 'rect' ? ['aggregate'] : []),
        'binColor',
        'binColorStep',
        'colorScheme',
        'colorReverse',
        'markColor',
        'colorLegendTitle',
        'colorLegendFormat',
        'legend',
      ],
    },
  ];
  if (pointLike) {
    groups.push({
      element: 'size',
      rows: ['sizeField', 'size', 'sizeRangeMin', 'sizeRangeMax', 'sizeGrowth', 'sizeLegendTitle', 'sizeLegendFormat'],
    });
  }
  groups.push({
    element: 'marks',
    rows: ['opacity', 'filled', 'pointShape', 'strokeWidth', 'interpolate', 'linePoints', 'lineDash', 'cornerRadius', 'barSpacing'],
  });
  return groups;
}

/** What the chart is made of. When this changes, an editor built for the old chart no longer fits. */
export function chartShape(spec: Spec): string {
  const channel = (name: string) => {
    const def = spec.encoding[name];
    return def ? `${def.field ?? ''}:${def.type ?? ''}:${def.aggregate ? 'a' : ''}` : '';
  };
  const stages = Array.isArray(spec.mark.stages) ? spec.mark.stages.join('>') : '';
  return [spec.mark.type, stages, ...['x', 'y', 'color', 'size', 'facet', 'detail'].map(channel)].join('|');
}

const axisAdvanced = (ch: 'x' | 'y') => {
  const C = ch.toUpperCase();
  return [`fit${C}`, `${ch}Min`, `${ch}Max`, `${ch}Reverse`, `${ch}AxisPosition`, `${ch}LabelAngle`, `${ch}Format`, `${ch}TickCount`, `${ch}Grid`, `${ch}Labels`];
};

/**
 * Options a section keeps behind its "More options" switch: the ones for finishing a chart, as
 * opposed to the ones for shaping it. What a section shows first is what decides what the chart is.
 */
export const ADVANCED: ReadonlySet<string> = new Set([
  'tooltip',
  ...axisAdvanced('x'),
  ...axisAdvanced('y'),
  'xDateFormat',
  'colorReverse',
  'colorLegendTitle',
  'colorLegendFormat',
  'sizeLegendTitle',
  'sizeLegendFormat',
  'pointShape',
  'strokeWidth',
  'lineDash',
  'cornerRadius',
  'barSpacing',
  'mapBorder',
  'sankeyMaxPerStage',
  'sankeyNodeWidth',
  'sankeyNodePadding',
]);
