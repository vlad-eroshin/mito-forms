# @mito-forms/core

The runtime of [Mito Forms](https://github.com/vlad-eroshin/mito-forms): it renders a React UI from a declaration
written as plain data.

You describe forms, fieldsets and fields, the conditions under which each appears, and where each value lives in the
object being edited. The runtime resolves every declared type to a component, keeps the state, evaluates the
conditions, and reports the edited object.

This package draws nothing itself. Components come from a registry, which an adapter supplies:

| Adapter | UI kit | On npm |
| :------ | :----- | :----- |
| [`@mito-forms/bulma`](https://www.npmjs.com/package/@mito-forms/bulma) | [Bulma](https://bulma.io/) | yes |
| [`@mito-forms/shadcn`](https://github.com/vlad-eroshin/mito-forms/tree/main/libs/shadcn) | [shadcn/ui](https://ui.shadcn.com/) and Tailwind CSS | not yet; build it from the repository |

## Install

```bash
npm install @mito-forms/core @mito-forms/bulma
```

React 18 or later is a peer dependency (releases up to 0.2.23-beta bundled React 19 as a direct dependency).

## Use

```tsx
import { FormEditor, type EditorMetadata } from '@mito-forms/core';
import { BULMA_REGISTRY } from '@mito-forms/bulma';

type Settings = { title?: string; legend?: string; grid?: boolean };

const declaration: EditorMetadata<Settings> = {
  forms: [
    {
      id: 'settings',
      showTitle: false,
      fieldSets: [
        {
          name: 'look',
          title: 'Appearance',
          fields: [
            { type: 'text', name: 'title', label: 'Title', dataPath: 'title' },
            { type: 'switch', name: 'grid', label: 'Show grid', dataPath: 'grid', default: true },
            {
              type: 'select',
              name: 'legend',
              label: 'Legend',
              dataPath: 'legend',
              default: 'right',
              options: [
                { label: 'Right', value: 'right' },
                { label: 'Bottom', value: 'bottom' },
                { label: 'Hidden', value: 'none' },
              ],
              // Shown only while the grid is on.
              render: '!{grid}',
            },
          ],
        },
      ],
    },
  ],
  reducersMap: {},
};

export function SettingsPanel({ value, onChange }: { value: Settings; onChange: (next: Settings) => void }) {
  return (
    <FormEditor<Settings>
      editorMetadata={declaration}
      initialData={value}
      data={value}
      onChange={next => onChange(next)}
      componentRegistry={BULMA_REGISTRY}
    />
  );
}
```

`dataPath` and the `data` prop were added after 0.2.23-beta. On that release, write changes with a reducer instead; see
the [declaration reference](https://github.com/vlad-eroshin/mito-forms/blob/main/docs/field-types.md#how-a-change-reaches-the-edited-object).

## What a declaration holds

- **Field types:** `text`, `textbox`, `password`, `number`, `slider`, `checkbox`, `switch`, `select`, `radio`,
  `buttonSelector`, `checkList`, `switchList`, `fileUpload`, `staticText`, `progress`, and a `divider`.
- **Fieldsets** with titles, collapsing and one- or two-column layouts, and **list editors** for arrays whose rows the
  user adds and removes.
- **Forms**, shown on one page or as tabs.
- **Conditions:** `render` takes a `!{...}` [JMESPath](https://jmespath.org/) expression over the current values, the
  whole editor state (`_STATE`) and your own context (`_CONTEXT`).
- **Values:** a field reads and writes a `dataPath` in the edited object, or a fieldset reducer folds its values in.
- **Data sources:** `dataBindings` fill a field's options from data your application supplies.
- **Validation:** `required`, built-in validators (`number`, `email`, ...), your own functions, and a validator for
  the whole result.

Every property of every type, with a minimal example of each field:
**[declaration reference](https://github.com/vlad-eroshin/mito-forms/blob/main/docs/field-types.md)**.

## `FormEditor` props

| Prop | Meaning |
| :--- | :------ |
| `editorMetadata` | The declaration. |
| `initialData` | The object being edited, as it is on first render. |
| `data` | Optional. The object as it is now. Pass it when something besides the editor can change the object, and the fields follow it. |
| `onChange(result, isValid, message)` | Called with the edited object after every change. |
| `componentRegistry` | The components to draw with, from an adapter or your own. |
| `contextParams` | Optional. Your own values, available to conditions as `_CONTEXT`. |
| `dataSourceStates` | Optional. Data for `dataBindings`, keyed by data source id. |
| `throttleChange`, `changeInterval` | Optional. Report changes after a pause in typing (default 1000 ms) instead of on every keystroke. |
| `editorRef` | Optional. A ref exposing `setData(newData)`. |

## Your own components

A registry maps each field type to a component and names the decorators that lay out fields and fieldsets. Start from
an adapter's registry and replace what you need, or implement `ComponentRegistry` from
[`types/registry.ts`](https://github.com/vlad-eroshin/mito-forms/blob/main/libs/core/src/types/registry.ts) for
another UI kit. An input component receives `FormInputFieldProps`: the field's `config`, its `value`, its resolved
`options`, and `onChange({ [config.name]: newValue })`.

## More

- [Repository and full README](https://github.com/vlad-eroshin/mito-forms)
- [Chart Studio](https://github.com/vlad-eroshin/mito-forms/tree/main/apps/chart-studio), a demo that puts this
  runtime's controls over a chart a model writes
- [Bulma Storybook](https://vlad-eroshin.github.io/mito-forms/storybook/bulma)

## License

[MIT](https://github.com/vlad-eroshin/mito-forms/blob/main/LICENSE) © [Vladislav Eroshin](https://github.com/vlad-eroshin)
