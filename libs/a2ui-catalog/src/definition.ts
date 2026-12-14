/**
 * The catalog's contract, with no React in it: what each component accepts, the functions, and the
 * guidance a model reads. An agent builds its prompt and validates its output from this file (or
 * from catalog.json, which is generated from it); the renderer adds the implementations.
 */
import { z } from 'zod';
import { Catalog, createFunctionImplementation, type FunctionImplementation } from '@a2ui/web_core';
import { CommonSchemas } from '@a2ui/web_core/v1_0';

export const MITO_CATALOG_ID = 'https://mito-forms.dev/a2ui/catalogs/forms/v0.1/catalog.json';
export const MITO_CATALOG_VERSION = '0.1.0-alpha';

const checks = CommonSchemas.Checkable.shape['@checks'];

/** What every input shares. */
const field = {
  label: CommonSchemas.DynamicString.optional().describe('Short label shown above the input.'),
  help: CommonSchemas.DynamicString.optional().describe('One line of help shown under the input.'),
  disabled: CommonSchemas.DynamicBoolean.optional().describe('True makes the input read-only.'),
  '@checks': checks,
};

const option = z.object({
  label: z.string(),
  value: z.string(),
  icon: z
    .string()
    .optional()
    .describe('Name of an icon the host application registered. Unknown names are ignored.'),
  disabled: z.boolean().optional(),
});
const options = z.array(option).min(1).describe('The choices, in display order.');

const one = CommonSchemas.DynamicString.describe(
  'The chosen option\'s value. Bind it with {"@path": ...} so the choice is written to the data model.'
);
const many = CommonSchemas.DynamicStringList.describe(
  'The chosen options\' values. Bind it with {"@path": ...} so the choice is written to the data model.'
);

export const FormApi = {
  name: 'Form',
  schema: z.object({
    title: CommonSchemas.DynamicString.optional(),
    description: CommonSchemas.DynamicString.optional(),
    layout: z
      .enum(['stack', 'strip'])
      .optional()
      .describe(
        'stack (default) lays the children top to bottom. strip lays them left to right in one row that scrolls sideways, for a wide, short space such as a toolbar of filters.'
      ),
    children: CommonSchemas.ChildList.describe('Field sets, inputs, notes and buttons, in order.'),
  }),
};

export const FieldSetApi = {
  name: 'FieldSet',
  schema: z.object({
    title: CommonSchemas.DynamicString,
    description: CommonSchemas.DynamicString.optional(),
    badge: CommonSchemas.DynamicString.optional().describe('A short mark shown beside the title, such as "set by model". Nothing is shown when empty.'),
    dismiss: CommonSchemas.Action.optional().describe('Shows a small × beside the title; pressing it sends this action. For a section the user may remove.'),
    collapsible: z.boolean().optional().describe('True lets the user fold the section.'),
    collapsed: z.boolean().optional().describe('True starts the section folded. Needs collapsible.'),
    columns: z.number().int().min(1).max(3).optional().describe('Lay the inputs out in this many columns. Default 1.'),
    children: CommonSchemas.ChildList,
  }),
};

export const WhenApi = {
  name: 'When',
  schema: z.object({
    condition: CommonSchemas.DynamicBoolean.describe(
      'The children are drawn only while this is true. Use a function such as equals, isOneOf, greaterThan, isEmpty, and, or, not.'
    ),
    children: CommonSchemas.ChildList,
  }),
};

export const RowApi = {
  name: 'Row',
  schema: z.object({
    align: z.enum(['start', 'end', 'between']).optional().describe('Default start.'),
    children: CommonSchemas.ChildList.describe('Laid out left to right, for example buttons.'),
  }),
};

export const NoteApi = {
  name: 'Note',
  schema: z.object({
    text: CommonSchemas.DynamicString,
    tone: z.enum(['plain', 'muted', 'warning']).optional().describe('Default plain.'),
  }),
};

export const ButtonApi = {
  name: 'Button',
  schema: z.object({
    label: CommonSchemas.DynamicString,
    variant: z.enum(['primary', 'secondary', 'ghost']).optional().describe('Default primary.'),
    disabled: CommonSchemas.DynamicBoolean.optional(),
    action: CommonSchemas.Action.describe(
      'What pressing it sends. Put the values the agent needs in the event context, as {"@path": ...} bindings.'
    ),
    '@checks': checks.describe('While any check fails the button is disabled, so use it to hold back an invalid form.'),
  }),
};

export const TextFieldApi = {
  name: 'TextField',
  schema: z.object({
    ...field,
    value: CommonSchemas.DynamicString,
    placeholder: z.string().optional(),
    multiline: z.boolean().optional().describe('True gives a taller box for longer text.'),
  }),
};

export const NumberFieldApi = {
  name: 'NumberField',
  schema: z.object({
    ...field,
    value: CommonSchemas.DynamicNumber,
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    placeholder: z.string().optional(),
  }),
};

export const SliderApi = {
  name: 'Slider',
  schema: z.object({
    ...field,
    value: CommonSchemas.DynamicNumber,
    min: z.number(),
    max: z.number(),
    step: z.number().positive().optional().describe('Default 1.'),
  }),
};

export const RangeFieldApi = {
  name: 'RangeField',
  schema: z.object({
    ...field,
    low: CommonSchemas.DynamicNumber.describe('The lower end of the chosen range. Bind it with {"@path": ...}.'),
    high: CommonSchemas.DynamicNumber.describe('The upper end of the chosen range. Bind it with {"@path": ...}.'),
    min: z.number().describe('The smallest value that can be chosen.'),
    max: z.number().describe('The largest value that can be chosen.'),
    step: z.number().positive().optional().describe('Values are multiples of this. Default: a round step giving 100 to 1000 stops.'),
    histogram: CommonSchemas.DynamicValue.optional().describe(
      'Counts of the data in equal-width bins from min to max, usually a binding to an array the application provides. Drawn as bars above the slider, with the bars inside the chosen range highlighted; the user can also drag across the bars to choose a range.'
    ),
  }),
};

export const DateRangeFieldApi = {
  name: 'DateRangeField',
  schema: z.object({
    ...field,
    low: CommonSchemas.DynamicString.describe('The first day of the chosen range, as "YYYY-MM-DD". Bind it with {"@path": ...}.'),
    high: CommonSchemas.DynamicString.describe('The last day of the chosen range, as "YYYY-MM-DD". Bind it with {"@path": ...}.'),
    min: z.string().describe('The earliest day that can be chosen, as "YYYY-MM-DD".'),
    max: z.string().describe('The latest day that can be chosen, as "YYYY-MM-DD".'),
    histogram: CommonSchemas.DynamicValue.optional().describe(
      'Counts of the data in equal-width bins of time from min to max, usually a binding to an array the application provides. Drawn as bars above the slider; the user can also drag across the bars to choose a range.'
    ),
  }),
};

export const SwitchApi = {
  name: 'Switch',
  schema: z.object({ ...field, value: CommonSchemas.DynamicBoolean }),
};

export const SelectApi = {
  name: 'Select',
  schema: z.object({ ...field, value: one, options, placeholder: z.string().optional() }),
};

export const SegmentedApi = {
  name: 'Segmented',
  schema: z.object({ ...field, value: one, options: options.describe('Two to five short choices, shown as a row of buttons.') }),
};

export const RadioListApi = {
  name: 'RadioList',
  schema: z.object({ ...field, value: one, options }),
};

export const CheckListApi = {
  name: 'CheckList',
  schema: z.object({ ...field, value: many, options }),
};

export const MultiSelectApi = {
  name: 'MultiSelect',
  schema: z.object({
    ...field,
    value: many,
    options,
    placeholder: z.string().optional().describe('Shown when nothing is chosen. Default "None".'),
  }),
};

export const SwitchListApi = {
  name: 'SwitchList',
  schema: z.object({ ...field, value: many, options }),
};

export const ListEditorApi = {
  name: 'ListEditor',
  schema: z.object({
    label: CommonSchemas.DynamicString.optional(),
    help: CommonSchemas.DynamicString.optional(),
    rows: CommonSchemas.ChildList.describe(
      'A template, {"componentId": "rule", "path": "/rules"}: the component is drawn once per entry of the array at path, and rows are added to and removed from that array. The component is usually a Row or FieldSet of inputs; inside it, bind with relative paths such as {"@path": "name"}, which resolve against the row.'
    ),
    newItem: z.record(z.unknown()).optional().describe('The object a new row starts as. Default {}.'),
    addLabel: z.string().optional().describe('Default "Add".'),
    minItems: z.number().int().min(0).optional(),
    maxItems: z.number().int().min(1).optional(),
  }),
};

export const COMPONENT_APIS = [
  FormApi,
  FieldSetApi,
  WhenApi,
  RowApi,
  NoteApi,
  ButtonApi,
  TextFieldApi,
  NumberFieldApi,
  SliderApi,
  RangeFieldApi,
  DateRangeFieldApi,
  SwitchApi,
  SelectApi,
  SegmentedApi,
  RadioListApi,
  CheckListApi,
  MultiSelectApi,
  SwitchListApi,
  ListEditorApi,
];

const any = CommonSchemas.DynamicValue;
const isBlank = (v: unknown) =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Comparisons for `When.condition` and for checks. The basic catalog's and/or/not combine them. */
export const MITO_FUNCTIONS: FunctionImplementation[] = [
  createFunctionImplementation(
    { name: 'equals', returnType: 'boolean', description: 'True when a and b are the same value.', schema: z.object({ a: any.optional(), b: any.optional() }) },
    args => args.a === args.b
  ),
  createFunctionImplementation(
    { name: 'isOneOf', returnType: 'boolean', description: 'True when value is one of options.', schema: z.object({ value: any.optional(), options: z.array(z.unknown()) }) },
    args => (args.options as unknown[]).includes(args.value)
  ),
  createFunctionImplementation(
    { name: 'includes', returnType: 'boolean', description: 'True when the list (for example a CheckList value) contains item.', schema: z.object({ list: any.optional(), item: any }) },
    args => Array.isArray(args.list) && args.list.includes(args.item)
  ),
  createFunctionImplementation(
    { name: 'isEmpty', returnType: 'boolean', description: 'True when value is missing, an empty string or an empty list.', schema: z.object({ value: any.optional() }) },
    args => isBlank(args.value)
  ),
  createFunctionImplementation(
    { name: 'greaterThan', returnType: 'boolean', description: 'True when a > b, both numbers.', schema: z.object({ a: CommonSchemas.DynamicNumber.optional(), b: CommonSchemas.DynamicNumber.optional() }) },
    args => typeof args.a === 'number' && typeof args.b === 'number' && args.a > args.b
  ),
  createFunctionImplementation(
    { name: 'lessThan', returnType: 'boolean', description: 'True when a < b, both numbers.', schema: z.object({ a: CommonSchemas.DynamicNumber.optional(), b: CommonSchemas.DynamicNumber.optional() }) },
    args => typeof args.a === 'number' && typeof args.b === 'number' && args.a < args.b
  ),
];

export const MITO_INSTRUCTIONS = `# mito-forms catalog: forms the user fills in

Use this catalog when you need structured input from the user: settings, filters, a clarifying question with several parts.

## Shape
- The root component (id "root") is a Form. Put FieldSets, inputs, Notes and a Row of Buttons in its children.
- Group related inputs in a FieldSet with a short title. Make rarely needed groups collapsible and collapsed.
- Every input binds its value to the data model: "value": {"@path": "/filter/column"}. The user's edits are written there at once and are not sent to you until a Button's action fires.
- Give the data model its starting values with updateDataModel, so no input starts empty by accident.
- End the form with a Button whose action.event.context carries the bindings you need back.

## Choosing an input
- Two to five short, exclusive choices: Segmented. More, or long labels: Select. When the user should see every choice with room to read: RadioList.
- Several of many: CheckList when there are few and room to show them all; MultiSelect, a dropdown with a tick per choice, when space is tight or there are more than about five. Independent on/off settings: SwitchList, or one Switch.
- A bounded number where the exact value matters less than the feel: Slider. Otherwise NumberField.
- A range between two numbers (from and to, minimum and maximum): one RangeField, never two Sliders or two NumberFields. Give it a histogram when the application offers one. A range between two dates: one DateRangeField, the same way.
- A list of rows the user adds to and removes from: ListEditor, whose rows template names one Row or FieldSet of inputs, bound with relative paths.

## Showing a field only when it applies
Wrap it in When. Do not send a second updateComponents to add or remove fields as the user edits: When reacts at once, in the browser.
{"id": "unitWhen", "component": "When", "condition": {"@call": "equals", "args": {"a": {"@path": "/filter/kind"}, "b": "range"}}, "children": ["min", "max"]}
Functions for conditions: equals, isOneOf, includes, isEmpty, greaterThan, lessThan, and and, or, not to combine them.

## Validation
Put "@checks" on the input they concern, each {"condition": ..., "message": ...} with a message a person can act on. Repeat the checks that must pass on the submit Button: it stays disabled while any of them fails.

## Wording
Labels are nouns of one to three words. Option labels are what the user would say, not the stored value. Do not repeat the label in the help line.`;

export type CatalogComponents<T> = T[];

/** The catalog's document fields, shared by the definition and the renderer's catalog. */
export const CATALOG_OPTIONS = {
  title: 'mito-forms: forms',
  description:
    'Form building blocks the A2UI basic catalog lacks: field sets, conditional fields, editable lists, and inputs with icons, rendered with shadcn/ui.',
  instructions: MITO_INSTRUCTIONS,
};

/** The catalog without implementations: enough to produce catalog.json and to validate messages. */
export function createMitoCatalogDefinition(extraFunctions: FunctionImplementation[] = []) {
  return new Catalog(
    MITO_CATALOG_ID,
    '1.0',
    COMPONENT_APIS as never,
    [...extraFunctions, ...MITO_FUNCTIONS],
    CATALOG_OPTIONS as never
  );
}
