# @mito-forms/shadcn

A shadcn/ui and Tailwind CSS 4 implementation for Mito Forms.

## Installation

```bash
npm install @mito-forms/shadcn @mito-forms/core
# or
pnpm add @mito-forms/shadcn @mito-forms/core
```

## Usage

Pass a declaration and the shadcn registry to `FormEditor`:

```tsx
import React from 'react';
import { EditorMetadata, FormEditor } from '@mito-forms/core';
import { SHADCN_REGISTRY } from '@mito-forms/shadcn';

const editorMetadata: EditorMetadata = {
  forms: [
    {
      id: 'profile',
      title: 'Profile',
      fieldSets: [
        {
          name: 'personal',
          title: 'Personal Information',
          showTitle: true,
          fields: [
            { name: 'firstName', type: 'text', label: 'First Name', required: true },
            { name: 'newsletter', type: 'switch', label: 'Subscribe to newsletter' },
            {
              name: 'email',
              type: 'text',
              label: 'Email',
              // shown only while the switch above is on
              render: '!{_STATE.profile.personal.data.newsletter}',
            },
          ],
        },
      ],
    },
  ],
  reducersMap: {},
};

export const MyForm = () => (
  <FormEditor
    editorMetadata={editorMetadata}
    initialData={{}}
    onChange={result => console.log(result)}
    componentRegistry={SHADCN_REGISTRY}
  />
);
```

### Styles

Importing `@mito-forms/shadcn` also imports its stylesheet (`dist/globals.css`): Tailwind's base layer, the shadcn
theme variables (light and `.dark`), and the utility classes the components use. It is precompiled, so your app does
not need Tailwind installed, but your bundler must be able to handle CSS imports. To retheme, override the CSS
variables (`--primary`, `--border`, `--radius`, ...) after the import.

React 18 or later is a peer dependency.

## Features

- **Modern Design**: Built with shadcn/ui components and Tailwind CSS 4
- **Accessible**: Uses Radix UI primitives for accessibility
- **Customizable**: All components can be customized or replaced
- **Type Safe**: Full TypeScript support

## Components

### Input Fields
- `TextField` - Text input
- `TextArea` - Multi-line text input
- `PasswordField` - Password input
- `CheckBox` - Checkbox input
- `Selector` - Select dropdown
- `SwitchField` - Toggle switch
- `RadioList` - Radio button group
- `FileUpload` - File upload input
- `ProgressBar` - Progress indicator
- `StaticText` - Read-only text display
- `ButtonSelector` - Button group selector
- `CheckList` - Checkbox group
- `SwitchList` - Switch group
- `NumberField` - Numeric input (`type: 'number'`); reports a number, honours `minValue` / `maxValue`
- `SliderField` - Single-value slider (`type: 'slider'`) with `minValue`, `maxValue` and `step`

### Utility Components
- `AddRowButton` - Add row button for lists
- `DeleteRowButton` - Delete row button for lists
- `LoadingIndicator` - Loading spinner
- `FormDivider` - Form section divider
- `TabbedSection` - Tabbed interface
- `ListEditor` - Editable table of records

### Decorators
- `FieldDecorator` - Label above the control, with help text and validation errors (`compactField`, the default)
- `HorizontalFieldDecorator` - Label beside the control (`horizontalField`)
- `FieldsetDecorator` - Fieldset grouping, optionally collapsible (default)
- `MultiColumnFieldsetDecorator` - Fields in a grid; set `customProps.columns` (`multiColumnFieldset`)
- `TableRowFieldsetDecorator` - One table row per record, used by `ListEditor` (`tableRowFieldset`)

## Customization

You can customize individual components by importing them directly:

```tsx
import { TextField, Button } from '@mito-forms/shadcn';

// Use components individually
```

Or build a registry with your own pieces swapped in:

```tsx
import { createShadcnComponentRegistry } from '@mito-forms/shadcn';

const registry = createShadcnComponentRegistry({
  inputFields: { text: MyTextField },
  decorators: { customDecorators: { cardFieldset: MyCardFieldset } },
});
```

Anything you do not override keeps the shadcn default. Each call returns a new registry, so the shared
`SHADCN_REGISTRY` is never modified.

## Development

```bash
# Install dependencies
pnpm install

# Build the package
pnpm build

# Run the tests
pnpm test

# Run Storybook (http://localhost:6007)
pnpm storybook
```
