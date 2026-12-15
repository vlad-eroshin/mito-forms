# Declaration reference

Everything a Mito Forms declaration can contain: the editor, its forms and fieldsets, and the 15 field types with their
properties. The source of truth is [`libs/core/src/types/editorMetadata.ts`](../libs/core/src/types/editorMetadata.ts);
this page is that file, arranged for reading.

A declaration is one `EditorMetadata` object:

```
EditorMetadata
└─ forms[]            FormMetadata
   └─ fieldSets[]     FieldSetMetadata, or a ListEditorMetadata for rows the user adds and removes
      └─ fields[]     InputField, or { type: 'divider' }
```

> **Released or not.** `number`, `slider`, `dataPath`, `omitDefault` and option `icon` were added after
> `@mito-forms/core` 0.2.23-beta. They need a later release, or the repository's `main` branch.

## Field types

Every field has a `name`, which is the key its value is reported under, and a `type`. The value column says what the
field hands back when the user changes it.

| `type` | Draws | Value | Properties it reads besides the common ones |
| :----- | :---- | :---- | :------------------------------------------ |
| `text` | Single-line text input | string | `placeHolderText`, `valueType`, `validator` |
| `textbox` | Multi-line text area | string | `placeHolderText`, `customProps.rows` |
| `password` | Masked text input | string | `placeHolderText` |
| `number` | Numeric input | number, or null when empty | `minValue`, `maxValue`, `step`, `placeHolderText` |
| `slider` | Single-value slider with a readout | number | `minValue` (0), `maxValue` (100), `step` (1), `default` |
| `checkbox` | One checkbox | boolean | |
| `switch` | One toggle | boolean | |
| `select` | Dropdown | the chosen option's `value` | `options`, `placeHolderText` |
| `radio` | Radio group | the chosen option's `value` | `options` |
| `buttonSelector` | Segmented buttons | the chosen option's `value` | `options` |
| `checkList` | Group of checkboxes | array of the checked options' values | `options` |
| `switchList` | Group of toggles | array of the switched-on options' values | `options` |
| `fileUpload` | File picker | the chosen `File` | |
| `staticText` | Read-only text | none; shows `value` | `value` |
| `progress` | Progress bar | none; shows `value` out of 100 | `value` |

`{ type: 'divider' }` is not a field: it draws a rule between fields and takes `style` (`solid`, `dashed`, `dotted`,
`rounded`, `double`) and `render`.

An adapter may not draw every type the same way, and a registry can replace or add types. A type the registry does not
know renders a placeholder that names it.

### Minimal examples

```ts
import type { InputField } from '@mito-forms/core';

const fields: InputField[] = [
  { type: 'text', name: 'title', label: 'Title', placeHolderText: 'Untitled' },
  { type: 'textbox', name: 'notes', label: 'Notes', customProps: { rows: 4 } },
  { type: 'password', name: 'secret', label: 'Password', required: true },
  { type: 'number', name: 'width', label: 'Width', minValue: 0, maxValue: 1200, step: 10 },
  { type: 'slider', name: 'opacity', label: 'Opacity', minValue: 0, maxValue: 1, step: 0.05, default: 1 },
  { type: 'checkbox', name: 'agree', label: 'I agree' },
  { type: 'switch', name: 'grid', label: 'Show grid', default: true },
  {
    type: 'select',
    name: 'legend',
    label: 'Legend',
    default: 'right',
    options: [
      { label: 'Right', value: 'right' },
      { label: 'Bottom', value: 'bottom' },
    ],
  },
  { type: 'radio', name: 'size', label: 'Size', options: ['Small', 'Medium', 'Large'] },
  {
    type: 'buttonSelector',
    name: 'scale',
    label: 'Scale',
    default: 'linear',
    options: [
      { label: 'Linear', value: 'linear' },
      { label: 'Log', value: 'log' },
    ],
  },
  { type: 'checkList', name: 'days', label: 'Days', options: ['Mon', 'Tue', 'Wed'] },
  { type: 'switchList', name: 'layers', label: 'Layers', options: ['Grid', 'Labels', 'Legend'] },
  { type: 'fileUpload', name: 'logo', label: 'Logo' },
  { type: 'staticText', name: 'hint', value: 'Changes apply at once.' },
  { type: 'progress', name: 'done', label: 'Progress', value: 40 },
];
```

## Properties every field accepts

| Property | Type | Meaning |
| :------- | :--- | :------ |
| `name` | string | Required. Key the value is reported under; unique within its fieldset. |
| `type` | see above | Required. |
| `label` | string | Text beside or above the input. |
| `helpText` | string | Shown under the input. |
| `placeHolderText` | string | Shown in an empty text, number or select input. |
| `default` | any | Value used when the edited object holds none. |
| `required` | boolean | An empty value makes the editor report `isValid: false`. |
| `disabled` | boolean | Greys the input out. The runtime also evaluates a `!{...}` string here, though the TypeScript type allows only a boolean for now. |
| `render` | boolean or `!{...}` | Whether the field is shown. See [Conditions](#conditions). |
| `value` | any, or a function of the edited object | A fixed or computed value. `dataPath` takes precedence. |
| `dataPath` | string | Dotted path into the edited object, such as `mark.opacity`. The field reads and writes there, so it needs no reducer. An emptied field removes the key. |
| `omitDefault` | boolean | With `dataPath`: when the value equals `default`, remove the key instead of storing it. |
| `options` | `InputOption[]`, `string[]`, or `!{...}` | Choices for the list types. |
| `dataBindings` | `DataSourceBinding[]` | Fill a property, usually `options`, from a data source. See [Data sources](#data-sources). |
| `validator` | `'required'`, `'number'`, `'string'`, `'email'`, `'emailMultiline'`, or a function | Checks the value; `number` also uses `minValue` and `maxValue`. |
| `valueType` | `'text'`, `'email'`, `'password'`, `'url'`, `'search'` | HTML input type for `text`. |
| `minValue`, `maxValue`, `step` | number | Bounds and increment for `number` and `slider`. |
| `fieldDecorator` | string | Name of a custom field decorator in the registry, for a different label and layout. |
| `customProps` | object | Passed through to the input and its decorator. What it means is up to the adapter. |

An option is a plain string, or:

| Property | Type | Meaning |
| :------- | :--- | :------ |
| `label` | string | Required. Text shown. |
| `value` | any | Required. What the field reports. |
| `icon` | string | Name of an icon in the registry's `icons`; an unknown name is ignored. |
| `disabled` | boolean | Shown but not selectable. |
| `checked` | boolean | Initial state in a `checkList` or `switchList`. |

## Fieldsets

A fieldset groups fields under an optional title. Its `name` is the key of its reducer.

| Property | Type | Meaning |
| :------- | :--- | :------ |
| `name` | string | Required. Unique within its form. |
| `fields` | array | Required. Fields and dividers. |
| `title`, `showTitle` | string, boolean | Heading and whether it is shown. |
| `collapsible`, `collapsed` | boolean | Whether the heading folds the fieldset, and its starting state. |
| `render` | boolean or `!{...}` | Whether the fieldset is shown. |
| `fieldsLayout` | `'compact'`, `'twoColumn'`, `'twoColumnJustified'` | Label above the input, or beside it. Overrides the editor's setting. |
| `jsonPath` | string | Where this fieldset's object lives in the edited data. |
| `dataSource` | `DataSourceBinding` | Data source the fieldset reads its values from. |
| `fieldSetDecorator` | string | Name of a custom fieldset decorator in the registry. |
| `customProps` | object | Passed to the decorator. |

### List editors

An entry in `fieldSets` with `type: 'fieldSetList'` edits an array: one row per item, each drawn from `rowFieldset`.

| Property | Type | Meaning |
| :------- | :--- | :------ |
| `name` | string | Required. |
| `rowFieldset` | `FieldSetMetadata` | Required. The fields of one row. Set its `arrangeFields` to `'row'`, `'column'` or `'tableRow'`. |
| `label`, `showHeader`, `showBorders` | string, boolean | Heading, column headings and row borders. |
| `canAddRows`, `canDeleteRows` | boolean | Whether rows can be added and removed. |
| `addButtonLabel` | string | Text of the add button. |
| `minItemsRequired` | number | Fewer rows than this is invalid. |
| `jsonPath` | string | Where the array lives in the edited data. |
| `render` | boolean or `!{...}` | Whether the list is shown. |

```ts
import type { FieldSetEntry } from '@mito-forms/core';

const people: FieldSetEntry = {
  type: 'fieldSetList',
  name: 'people',
  label: 'People',
  addButtonLabel: 'Add person',
  rowFieldset: {
    name: 'person',
    arrangeFields: 'tableRow',
    fields: [
      { type: 'text', name: 'name', label: 'Name', required: true },
      { type: 'text', name: 'email', label: 'Email', validator: 'email' },
    ],
  },
};
```

## Forms and the editor

| On | Property | Type | Meaning |
| :- | :------- | :--- | :------ |
| form | `id` | string | Required. Unique within the editor. |
| form | `fieldSets` | array | Required. Fieldsets and list editors. |
| form | `title`, `showTitle` | string, boolean | Heading; also the tab label. |
| form | `jsonPath` | string | Where this form's object lives in the edited data. |
| editor | `forms` | array | Required. |
| editor | `reducersMap` | object | Required; `{}` when every field uses `dataPath`. See below. |
| editor | `displayAs` | `'onePage'` or `'tabSet'` | All forms on one page, or one tab per form. |
| editor | `activeForm` | string | Id of the tab open first. |
| editor | `fieldsLayout` | as on a fieldset | Default for every fieldset. |
| editor | `title` | string | Heading of the editor. |
| editor | `dataSources` | `DataSourceConfig[]` | Data the fields can bind to. |
| editor | `resultValidator` | function | Checks the whole edited object; returns `{ isValid, message }`. |

### How a change reaches the edited object

Two ways, which can be mixed:

- **`dataPath` on the field.** The field reads and writes one place in the edited object. No code.
- **A reducer for the fieldset.** `reducersMap[formId][fieldSetName]` is a function
  `(editorData, newValues, contextParams) => editorData` that folds the fieldset's values into the object. Use it
  when one control changes several things, or the stored shape differs from what the control shows.

A field with neither is reported under `formId.fieldSetName.fieldName` of the result.

## Conditions

`render` on a field, fieldset or list, and `options` on a field, accept a string of the form `!{...}` holding a
[JMESPath](https://jmespath.org/) expression. It is evaluated on every change against:

| Name | Holds |
| :--- | :---- |
| the field names of the current fieldset | their current values |
| `_STATE` | every form's state: `_STATE.<formId>.<fieldSetName>.data.<fieldName>` |
| `_CONTEXT` | the `contextParams` passed to `FormEditor` |

```ts
{ type: 'text', name: 'other', label: 'Which one?', render: "!{kind == 'other'}" }
```

A truthy result (true, a non-empty array or string, a non-null value) shows the element. String literals take single
quotes or backticks, as JMESPath requires.

## Data sources

A field can take a property, usually `options`, from data the host application supplies. Declare the binding on the
field and pass the data to `FormEditor` in `dataSourceStates`, keyed by `datasourceId`:

```ts
import { AccessorType, type InputField } from '@mito-forms/core';

const column: InputField = {
  type: 'select',
  name: 'column',
  label: 'Column',
  dataBindings: [
    {
      datasourceId: 'columns',
      targetProperty: 'options',
      accessor: { type: AccessorType.JsonPath, jsonPath: '[].{value: name, label: name}' },
    },
  ],
};
```
