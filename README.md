# Mito Forms

**Render React UI from declarative JSON metadata.**

[![Mito Forms CI](https://github.com/vlad-eroshin/mito-forms/actions/workflows/devBuild.yml/badge.svg)](https://github.com/vlad-eroshin/mito-forms/actions/workflows/devBuild.yml)
[![@mito-forms/core on npm](https://img.shields.io/npm/v/%40mito-forms%2Fcore?label=%40mito-forms%2Fcore)](https://www.npmjs.com/package/@mito-forms/core)
[![@mito-forms/shadcn on npm](https://img.shields.io/npm/v/%40mito-forms%2Fshadcn?label=%40mito-forms%2Fshadcn)](https://www.npmjs.com/package/@mito-forms/shadcn)
[![@mito-forms/bulma on npm](https://img.shields.io/npm/v/%40mito-forms%2Fbulma?label=%40mito-forms%2Fbulma)](https://www.npmjs.com/package/@mito-forms/bulma)

Mito Forms is a runtime that turns a declaration into a working UI. You describe forms, fieldsets, fields, their
conditions, and their data sources as plain metadata; the runtime resolves each declared type to a component, manages
state, and reports the edited result.

Because the UI is data rather than hand-written JSX, it can be stored, versioned, sent from a server, or generated at
runtime, and the same declaration renders with any component set you register.

## Quick look

<table>
<tr>
<th>Declaration</th>
<th>Rendered UI</th>
</tr>
<tr>
<td>

```ts
import { EditorMetadata } from '@mito-forms/core';

export const basicEditor: EditorMetadata = {
  forms: [
    {
      id: 'form1',
      title: 'Basic Form',
      fieldSets: [
        {
          name: 'fieldset1',
          fields: [
            {
              type: 'text',
              name: 'username',
              label: 'User Name',
              required: true,
              customProps: { leftIcon: 'faUser' },
            },
            {
              type: 'password',
              name: 'password',
              label: 'Password',
              required: true,
              customProps: { leftIcon: 'faKey' },
            },
            {
              type: 'select',
              name: 'selector',
              label: 'Select Option',
              default: 1,
              options: [
                { label: 'Option 1', value: 1 },
                { label: 'Option 2', value: 2 },
              ],
              customProps: { leftIcon: 'faHome' },
            },
          ],
        },
      ],
    },
  ],
  reducersMap: {},
};
```

</td>
<td>

<img src="docs/quick-look.png" alt="The form rendered from the declaration: User Name, Password, and Select Option fields" width="440">

</td>
</tr>
</table>

More declarations and the UI they produce: [live Storybook](https://vlad-eroshin.github.io/mito-forms/storybook/bulma).

## Install

Install the core runtime and one adapter:

```bash
npm install @mito-forms/core @mito-forms/shadcn
```

Pass a declaration and the adapter's component registry to `FormEditor`:

```tsx
import { FormEditor } from '@mito-forms/core';
import { SHADCN_REGISTRY } from '@mito-forms/shadcn';

<FormEditor
  editorMetadata={basicEditor}
  initialData={{}}
  onChange={result => console.log(result)}
  componentRegistry={SHADCN_REGISTRY}
/>;
```

The same declaration renders with Bulma by swapping the adapter: install `@mito-forms/bulma` and pass
`BULMA_REGISTRY` from it instead.

## How it works

- **Component registry.** A declared `type` (`text`, `select`, `switchList`, ...) is resolved to an implementation
  through a `ComponentRegistry` ([`types/registry.ts`](libs/core/src/types/registry.ts)). The core ships no visual
  components; swap the registry and the same declaration renders with a different UI kit.
- **Expression layer.** Attributes such as `render` and `value` accept `!{...}` [JMESPath](https://jmespath.org/)
  expressions, evaluated against live form state and context. See [Conditional logic](#conditional-logic).
- **Data binding.** Fields declare `dataBindings` to named data sources, and accessors
  ([`data/accessor`](libs/core/src/data/accessor)) pull values out of them by property or JSON path, so options and
  values can come from an API instead of the declaration.

What follows from that design:

- **Declarative.** Forms, tabs, fieldsets, list editors, and fields are plain data, fixed or generated at runtime.
- **UI-kit agnostic.** Core logic is separate from rendering; adapters (shadcn/ui, Bulma) are independent packages.
- **Self-contained state.** No Redux, Zustand, or Recoil; state lives in the editor, with reducers you can supply.
- **Extensible.** Register custom field types, validators, and decorators for field, fieldset, and form layout.
- **Typed.** Written in TypeScript; declarations are checked and auto-completed in the editor.
- **Small.** Few runtime dependencies beyond React and JMESPath.

## Conditional logic

Mito Forms uses **JMESPath** expressions to control field visibility and dynamic behavior.

### How it works

- Each field can have an optional `render` or `disabled`.
- The condition must be written inside `!{<path>}` using a **JMESPath** expression.
- At runtime, Mito Forms evaluates the JMESPath expression against the current form state and other contextual objects (
  `_STATE`, `_CONTEXT`, and current fieldset field values).

If the evaluated result is truthy (non-empty array, true value, non-null), the field will be shown or enabled.

### Example

Only show field if `color` selected is `blue`

```json
{
  "name": "favoriteColor",
  ........................
  "render": "!{_STATE.Form1.fieldset2.data.color == `blue`}"
}
```

Disable field if user indicated that he has a car

```json
{
  "name": "makeOfTheCar",
  ........................
  "disabled": "!{_STATE.Form1.fieldset2.data.userHasNoCar}"
}
```

### Expression Rules

- Expressions must start and end with `{}`.
- Inside the braces `{}`, you must use **JMESPath** syntax.
- String comparisons must use backticks \` in JMESPath.
- Array filtering and projections are fully supported.

### Resources

- [JMESPath Tutorial](https://jmespath.org/tutorial.html)
- [JMESPath Examples](https://jmespath.org/examples.html)

## Showcase: Chart Studio

**[apps/chart-studio](apps/chart-studio)** — a model emits a Vega-Lite spec, Mito Forms gives you real
controls over it. Ask for a chart in plain language, then adjust it by moving controls instead of asking again.

It is the clearest demonstration of what a declaration-driven runtime buys you. The chart controls are
authored once, and each one carries a condition evaluated against the current spec — `stack` appears when
the mark is stackable and a colour field is bound, `interpolate` when the mark is a line or an area, `timeUnit` when the
x encoding is temporal. Switch from bar to line and the panel reshapes itself. Nothing regenerated it; the
conditions re-evaluated.

```bash
echo 'CHART_STUDIO_MODEL=fake' > apps/chart-studio/.env.local   # no API key needed
pnpm --filter @mito-forms/chart-studio dev
```

See the [Chart Studio README](apps/chart-studio) for the architecture, the agent contract, and how hand
edits are protected from the model.

## Packages

The core runtime plus two adapters. Pick the adapter that matches your UI kit, or write your own registry.

| Package                              | What it is                                                                                                      |
| :----------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| [`@mito-forms/core`](libs/core)      | UI-kit-agnostic runtime: registry, state, expressions, data binding                                             |
| [`@mito-forms/shadcn`](libs/shadcn)  | [shadcn/ui](https://ui.shadcn.com/) and Tailwind CSS adapter: inputs, layouts, tabs, list editors                |
| [`@mito-forms/bulma`](libs/bulma)    | [Bulma](https://bulma.io/) adapter: inputs, layouts, tabs, list editors                                         |
| [`chart-studio`](apps/chart-studio)  | Demo app (not published): agent-driven Vega-Lite editing on the shadcn adapter                                   |

## Development

To build all Mito Forms packages (core and UI libraries):

```bash
pnpm run build
```

This will:

- Build `libs/core`
- Build `libs/shadcn`
- Build `libs/bulma`
- Type-check and build `apps/chart-studio`

### Developing locally

Each adapter has its own Storybook. For shadcn (port 6007):

```bash
cd libs/shadcn
pnpm run storybook
```

For Bulma (port 6006):

```bash
cd libs/bulma
pnpm run storybook
```

Make sure the core package is built first if you modify it.

## Roadmap

- Support for additional UI frameworks (Material UI, Bootstrap, etc.)
- Dynamic field validation rules
- More powerful form layout options

## License

[MIT](LICENSE) © [Vladislav Eroshin](https://github.com/vlad-eroshin)
