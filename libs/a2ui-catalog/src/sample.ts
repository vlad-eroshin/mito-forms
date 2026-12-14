import { MITO_CATALOG_ID } from './definition';

/**
 * A complete surface that uses every component: the gallery renders it and the tests validate it,
 * so the example in the README cannot drift from what the catalog accepts.
 */
export const SAMPLE_SURFACE_ID = 'mito-sample';

const path = (p: string) => ({ '@path': p });
const call = (name: string, args: Record<string, unknown>) => ({ '@call': name, args });

export const SAMPLE_MESSAGES = [
  { version: '1.0', createSurface: { surfaceId: SAMPLE_SURFACE_ID, catalogId: MITO_CATALOG_ID } },
  {
    version: '1.0',
    updateDataModel: {
      surfaceId: SAMPLE_SURFACE_ID,
      path: '/',
      value: {
        filter: { column: 'Horsepower', op: 'gte', threshold: 100, origins: ['USA', 'Japan'], low: 2000, high: 3500, from: '1973-01-01', to: '1979-12-31' },
        weights: [2, 9, 21, 34, 41, 38, 30, 27, 22, 25, 19, 14, 11, 8, 5, 3],
        look: { title: '', density: 'comfortable', toggles: ['tooltip'], labels: true, top: 10, cylinders: ['4', '6', '8'] },
        rules: [{ column: 'Origin', equals: 'Europe' }],
      },
    },
  },
  {
    version: '1.0',
    updateComponents: {
      surfaceId: SAMPLE_SURFACE_ID,
      components: [
        {
          id: 'root',
          component: 'Form',
          title: 'Refine the chart',
          description: 'Every control below is a mito-forms input, placed by A2UI messages.',
          children: ['filter', 'look', 'rulesSet', 'buttons'],
        },

        { id: 'filter', component: 'FieldSet', title: 'Filter', children: ['column', 'numeric', 'category', 'weight', 'built'] },
        {
          id: 'built',
          component: 'DateRangeField',
          label: 'Built',
          min: '1970-01-01',
          max: '1982-12-31',
          low: path('/filter/from'),
          high: path('/filter/to'),
          histogram: path('/weights'),
        },
        {
          id: 'weight',
          component: 'RangeField',
          label: 'Weight',
          min: 1600,
          max: 5200,
          step: 50,
          low: path('/filter/low'),
          high: path('/filter/high'),
          histogram: path('/weights'),
        },
        {
          id: 'column',
          component: 'Select',
          label: 'Column',
          value: path('/filter/column'),
          options: [
            { label: 'Horsepower', value: 'Horsepower', icon: 'quantitative' },
            { label: 'Origin', value: 'Origin', icon: 'nominal' },
            { label: 'Year', value: 'Year', icon: 'temporal' },
          ],
        },
        {
          id: 'numeric',
          component: 'When',
          condition: call('equals', { a: path('/filter/column'), b: 'Horsepower' }),
          children: ['op', 'threshold'],
        },
        {
          id: 'op',
          component: 'Segmented',
          label: 'Keep rows where it is',
          value: path('/filter/op'),
          options: [
            { label: 'At least', value: 'gte' },
            { label: 'At most', value: 'lte' },
          ],
        },
        { id: 'threshold', component: 'Slider', label: 'Threshold', min: 0, max: 250, step: 5, value: path('/filter/threshold') },
        {
          id: 'category',
          component: 'When',
          condition: call('equals', { a: path('/filter/column'), b: 'Origin' }),
          children: ['origins'],
        },
        {
          id: 'origins',
          component: 'CheckList',
          label: 'Origins to keep',
          value: path('/filter/origins'),
          options: [
            { label: 'USA', value: 'USA' },
            { label: 'Europe', value: 'Europe' },
            { label: 'Japan', value: 'Japan' },
          ],
          '@checks': [
            {
              condition: call('not', { value: call('isEmpty', { value: path('/filter/origins') }) }),
              message: 'Keep at least one origin.',
            },
          ],
        },

        {
          id: 'look',
          component: 'FieldSet',
          title: 'Look',
          collapsible: true,
          columns: 2,
          children: ['title', 'top', 'density', 'toggles', 'labels', 'cylinders'],
        },
        {
          id: 'title',
          component: 'TextField',
          label: 'Title',
          placeholder: 'Untitled chart',
          value: path('/look/title'),
          '@checks': [
            { condition: call('required', { value: path('/look/title') }), message: 'Give the chart a title.' },
          ],
        },
        { id: 'top', component: 'NumberField', label: 'Show top', help: 'Rows kept after sorting.', min: 1, max: 50, value: path('/look/top') },
        {
          id: 'density',
          component: 'RadioList',
          label: 'Density',
          value: path('/look/density'),
          options: [
            { label: 'Comfortable', value: 'comfortable' },
            { label: 'Compact', value: 'compact' },
          ],
        },
        {
          id: 'toggles',
          component: 'SwitchList',
          label: 'Show',
          value: path('/look/toggles'),
          options: [
            { label: 'Tooltip', value: 'tooltip' },
            { label: 'Legend', value: 'legend' },
            { label: 'Grid lines', value: 'grid' },
          ],
        },
        {
          id: 'cylinders',
          component: 'MultiSelect',
          label: 'Cylinders',
          value: path('/look/cylinders'),
          options: ['3', '4', '5', '6', '8'].map(n => ({ label: `${n} cylinders`, value: n })),
        },
        { id: 'labels', component: 'Switch', label: 'Value labels', value: path('/look/labels') },

        { id: 'rulesSet', component: 'FieldSet', title: 'Highlight rules', children: ['rulesNote', 'rules'] },
        { id: 'rulesNote', component: 'Note', tone: 'muted', text: 'Rows that match a rule are drawn in the accent colour.' },
        {
          id: 'rules',
          component: 'ListEditor',
          rows: { componentId: 'rule', path: '/rules' },
          newItem: { column: 'Origin', equals: '' },
          addLabel: 'Add rule',
          maxItems: 4,
        },
        { id: 'rule', component: 'FieldSet', title: 'Rule', columns: 2, children: ['ruleColumn', 'ruleEquals'] },
        {
          id: 'ruleColumn',
          component: 'Select',
          label: 'Column',
          value: path('column'),
          options: [
            { label: 'Origin', value: 'Origin', icon: 'nominal' },
            { label: 'Cylinders', value: 'Cylinders', icon: 'quantitative' },
          ],
        },
        { id: 'ruleEquals', component: 'TextField', label: 'Equals', value: path('equals') },

        { id: 'buttons', component: 'Row', align: 'end', children: ['cancel', 'apply'] },
        { id: 'cancel', component: 'Button', label: 'Cancel', variant: 'ghost', action: { event: { name: 'cancel' } } },
        {
          id: 'apply',
          component: 'Button',
          label: 'Apply',
          action: {
            event: {
              name: 'apply',
              context: { filter: path('/filter'), look: path('/look'), rules: path('/rules') },
            },
          },
          '@checks': [
            { condition: call('required', { value: path('/look/title') }), message: 'Give the chart a title first.' },
          ],
        },
      ],
    },
  },
];
