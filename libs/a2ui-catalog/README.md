# @mito-forms/a2ui-catalog

A forms catalog for [A2UI](https://a2ui.org) v1.0. It plugs into the official React renderer
(`@a2ui/react`) and gives an agent the form building blocks the basic catalog does not have, drawn
with mito-forms' shadcn/ui inputs.

Status: alpha. The component names and properties may still change.

## What is in it

| Kind | Components |
| --- | --- |
| Structure | `Form` (stacked, or a sideways-scrolling strip), `FieldSet` (titled, collapsible, 1 to 3 columns), `When` (conditional fields), `Row`, `Note`, `Button` |
| Inputs | `TextField`, `NumberField`, `Slider`, `RangeField`, `DateRangeField` (two ends, with a histogram to brush), `Switch`, `Select` (options with icons), `Segmented`, `RadioList`, `CheckList`, `MultiSelect` (a dropdown with a tick per choice), `SwitchList` |
| Lists | `ListEditor` (rows the user adds and removes) |

Functions for conditions and checks: `equals`, `isOneOf`, `includes`, `isEmpty`, `greaterThan`,
`lessThan`.

The catalog also carries `instructions`: guidance for the model on which input to choose, how to
bind values, and how to show a field only when it applies.

## Rendering

```tsx
import { MessageProcessor, STRICT_VALIDATION } from '@a2ui/web_core';
import { BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1';
import { A2uiSurface } from '@a2ui/react';
import { createMitoCatalog } from '@mito-forms/a2ui-catalog';

const catalog = createMitoCatalog({
  // Adds required, regex, and, or, not, formatString and the rest, so a surface needs one catalog.
  functions: BASIC_FUNCTIONS,
  // Optional: icons that options can name.
  icons: { quantitative: NumberIcon },
});

const processor = new MessageProcessor([catalog], undefined, {
  outboundListener: sendToAgent,
  unifiedOutbound: true,
  // Off by default. Without it the processor accepts components no catalog defines.
  validationConfig: STRICT_VALIDATION,
});
processor.processMessages(messagesFromAgent);

// then, for each surface in processor.model.surfacesMap:
<A2uiSurface surface={surface} />;
```

The components are styled with Tailwind classes and shadcn/ui theme tokens. Add this package's
sources to Tailwind's scan, next to `@mito-forms/shadcn`:

```css
@source '../node_modules/@mito-forms/a2ui-catalog/dist';
```

## The agent side

`catalog.json` is the catalog document: a JSON Schema for every component and function, plus the
instructions. Give it to the agent, or build it in code without React:

```ts
import { createMitoCatalogDefinition } from '@mito-forms/a2ui-catalog/definition';

const document = createMitoCatalogDefinition().toJson();
```

The whole document is long. `catalogPrompt()` turns it into a compact reference for a prompt: one line
per component with its properties, then the functions and the instructions. It has no React in it
either:

```ts
import { catalogPrompt } from '@mito-forms/a2ui-catalog/prompt';
import catalog from '@mito-forms/a2ui-catalog/catalog.json';

const reference = catalogPrompt(catalog);
```

`catalog.json` is generated from `src/definition.ts`. After changing the definition run
`pnpm generate`; a test fails while the two differ.

## A surface

`src/sample.ts` holds a complete example that uses every component; the tests validate it and Chart
Studio renders it at `/?a2ui`. A conditional field looks like this:

```json
{
  "id": "numeric",
  "component": "When",
  "condition": { "@call": "equals", "args": { "a": { "@path": "/filter/column" }, "b": "Horsepower" } },
  "children": ["op", "threshold"]
}
```

## Not yet here

- One app uses it with a real model: Chart Studio's filter strip, where the agent sends a panel of
  `FieldSet`, `RangeField`, `DateRangeField` and `MultiSelect`. The other components have only been
  rendered from the hand-written sample.
- Options are fixed lists, not bound to the data model.
- The inputs come from `@mito-forms/shadcn`; there is no Bulma version.
