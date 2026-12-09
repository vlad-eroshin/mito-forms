# @mito-forms/core

**Mito Forms Core** is the lightweight, framework-agnostic core engine for building dynamic, state-managed forms.  
It provides a highly flexible and minimalistic foundation for form state management, input validation, and dynamic
updates — without forcing any specific UI framework or heavy dependencies.

This package powers Mito Forms' modular architecture, allowing it to adapt easily to various UI libraries (e.g., React,
Material UI, Bulma, Bootstrap) while keeping your form logic cleanly separated from your components.

---

## Features

- 🚀 **Lightweight:** Minimal runtime footprint with no external UI dependencies.
- 🔄 **Dynamic Forms:** Supports dynamic field updates, conditional logic, and computed fields.
- 🗋l **Validation Engine:** Built-in support for synchronous and asynchronous validation.
- 🧹 **Composable:** Cleanly separate form state, field definitions, and validation logic.
- 🛠️ **Framework-Agnostic:** Integrates easily with React, Vue, Angular, or any rendering system.

---

## Installation

```bash
npm install @mito-forms/core
# or
pnpm add @mito-forms/core
# or
yarn add @mito-forms/core
```

---

## Core Concepts

- **Form State** — Central store for all fields and their metadata (values, errors, touched status, etc.)
- **Field Definitions** — Define initial values, validators, and dynamic behaviors.
- **Validators** — Built-in rules like `required`, `email`, `minLength`, and ability to add custom ones.
- **Subscriptions** — Listen reactively to form or field-level changes.

---

## Declaration schema and validation

A declaration that arrives as data (from a server, a file, or a model) can be checked before it is rendered.

```ts
import { FormEditor, formatDeclarationErrors, validateDeclaration } from '@mito-forms/core';

const result = validateDeclaration(untrusted, { componentRegistry });

if (result.valid) {
  render(<FormEditor editorMetadata={result.declaration} componentRegistry={componentRegistry} ... />);
} else {
  console.error(formatDeclarationErrors(result.errors));
}
```

`validateDeclaration(input, options?)` accepts an object or a JSON string and never throws on bad input.

- On success, `result.declaration` is a copy ready for `FormEditor`, with `reducersMap` defaulted to `{}`.
- On failure, `result.errors` lists `{ path, rule, message }`, where `path` is a JSON Pointer such as
  `/forms/0/fieldSets/1/fields/2/type`. `formatDeclarationErrors` turns them into one line each, which is also a
  useful message to send back to a model for a retry.

| Option              | Effect                                                                                         |
| :------------------ | :--------------------------------------------------------------------------------------------- |
| `componentRegistry` | Also reject field types and decorator names the registry cannot render.                        |
| `dataSourceIds`     | Ids of data sources the host provides. Bindings to ids that are neither declared nor listed fail. |

### The schema

The wire format is described by a JSON Schema (draft-07), version `1.0`:

- as a file: [`schema/declaration.v1.schema.json`](schema/declaration.v1.schema.json), importable as
  `@mito-forms/core/declaration.schema.json`
- as an object: `DECLARATION_SCHEMA`, with `DECLARATION_SCHEMA_VERSION` and `DECLARATION_SCHEMA_ID`

It can be given to a model as a structured-output or tool schema; every property carries a description.

The schema covers the part of `EditorMetadata` that survives JSON. Functions are not part of it: `reducersMap` must be
omitted or empty, `validator` must be one of the built-in names, and `resultValidator` is not allowed. Without
reducers the editor reports its result as `<formId>.<fieldSetName>.data.<fieldName>`. Unknown properties are
rejected, except inside `customProps`.

### Rules beyond the schema

`validateDeclaration` also checks what a schema cannot express. Each has a `rule` name in the error:

| Rule                   | Rejects                                                                       |
| :--------------------- | :---------------------------------------------------------------------------- |
| `duplicateId`          | Two forms with the same `id`                                                  |
| `duplicateName`        | Two fieldsets with the same name in a form, or two fields in a fieldset       |
| `unknownForm`          | `activeForm` that matches no form                                             |
| `expression`           | A `!{...}` value that is not parseable JMESPath                               |
| `missingOptions`       | `select`, `radio`, `buttonSelector` or `checkList` with no options or binding |
| `range`                | `minValue` greater than `maxValue`                                            |
| `unknownDataSource`    | A binding to a data source that is not known                                  |
| `unsupportedFieldType` | A field type the given registry has no component for                          |
| `unknownDecorator`     | A decorator name the given registry has not registered                        |

## Contributing

We welcome contributions to improve Mito Forms Core!  
If you'd like to help:

1. Fork the repository
2. Create a new branch
3. Submit a pull request

Please ensure your code follows the existing style and passes all tests.

---

## License

MIT License © 2025 [Vladislav Eroshin](https://github.com/vlad-eroshin)
