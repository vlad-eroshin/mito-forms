/**
 * JSON Schema (draft-07) for a serialized Mito Forms declaration.
 *
 * This is the wire format: the subset of `EditorMetadata` that survives JSON.
 * Functions (reducers, custom validators, value accessors) are not part of it;
 * a host supplies those in code after validating the declaration.
 *
 * The same schema is published as `schema/declaration.v1.schema.json`.
 * `declarationSchema.test.ts` fails if the two drift apart.
 */
export const DECLARATION_SCHEMA_VERSION = '1.0';

export const DECLARATION_SCHEMA_ID =
  'https://raw.githubusercontent.com/vlad-eroshin/mito-forms/main/libs/core/schema/declaration.v1.schema.json';

const EXPRESSION_DESCRIPTION =
  'A JMESPath expression wrapped in !{...}, evaluated against live form state. ' +
  'Form state is reachable as _STATE.<formId>.<fieldSetName>.data.<fieldName>, host context as _CONTEXT.';

export const DECLARATION_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: DECLARATION_SCHEMA_ID,
  title: 'Mito Forms declaration',
  description:
    'Declares an editor: one or more forms, each made of fieldsets (groups of fields) and list editors ' +
    '(editable tables of records).',
  type: 'object',
  required: ['forms'],
  additionalProperties: false,
  properties: {
    $schema: {
      type: 'string',
      description: 'Optional pointer to this schema. Ignored at runtime.',
    },
    title: { type: 'string', description: 'Editor title.' },
    forms: {
      type: 'array',
      minItems: 1,
      items: { $ref: '#/definitions/form' },
      description: 'Forms in the editor. Each needs an id that is unique within the editor.',
    },
    displayAs: {
      enum: ['tabSet', 'onePage'],
      description:
        "'tabSet' puts each form in its own tab; 'onePage' lists all forms on one screen.",
    },
    activeForm: {
      type: 'string',
      description: 'Id of the form shown first. Must match the id of one of the forms.',
    },
    fieldsLayout: { $ref: '#/definitions/fieldsLayout' },
    dataSources: {
      type: 'array',
      items: { $ref: '#/definitions/dataSource' },
      description: 'Data sources fields can bind to. The host is responsible for loading them.',
    },
    reducersMap: {
      type: 'object',
      maxProperties: 0,
      description:
        'Reserved. Reducers are functions and cannot be serialized, so this must be omitted or empty. ' +
        'Without reducers the result is nested as <formId>.<fieldSetName>.data.<fieldName>.',
    },
  },
  definitions: {
    expression: {
      type: 'string',
      pattern: '^!\\{[\\s\\S]+\\}$',
      description: EXPRESSION_DESCRIPTION,
    },
    condition: {
      anyOf: [{ type: 'boolean' }, { $ref: '#/definitions/expression' }],
      description: 'Either a fixed boolean or an expression that yields one.',
    },
    fieldsLayout: {
      enum: ['compact', 'twoColumn', 'twoColumnJustified'],
      description: "'compact' puts labels above controls; the twoColumn variants put them beside.",
    },
    customProps: {
      type: 'object',
      description:
        'Free-form properties passed through to the component or decorator that renders this item.',
    },
    form: {
      type: 'object',
      required: ['id', 'fieldSets'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', minLength: 1, description: 'Unique within the editor.' },
        title: { type: 'string' },
        showTitle: { type: 'boolean' },
        jsonPath: {
          type: 'string',
          description:
            'JMESPath to the object, inside the data being edited, that this form reads from.',
        },
        fieldSets: {
          type: 'array',
          minItems: 1,
          items: { $ref: '#/definitions/fieldSetEntry' },
        },
      },
    },
    fieldSetEntry: {
      anyOf: [{ $ref: '#/definitions/fieldSet' }, { $ref: '#/definitions/listEditor' }],
      description: "A fieldset, or a list editor when type is 'fieldSetList'.",
    },
    fieldSet: {
      type: 'object',
      required: ['name', 'fields'],
      additionalProperties: false,
      properties: {
        type: { const: 'fieldSet' },
        name: { type: 'string', minLength: 1, description: 'Unique within its form.' },
        title: { type: 'string' },
        showTitle: { type: 'boolean' },
        fields: {
          type: 'array',
          items: { $ref: '#/definitions/fieldEntry' },
        },
        fieldsLayout: { $ref: '#/definitions/fieldsLayout' },
        arrangeFields: { enum: ['column', 'row', 'tableRow'] },
        render: {
          $ref: '#/definitions/condition',
          description: 'When false the whole fieldset is hidden.',
        },
        disabled: { $ref: '#/definitions/condition' },
        collapsible: {
          type: 'boolean',
          description: 'Lets the user collapse and expand the fieldset.',
        },
        collapsed: { type: 'boolean', description: 'Initial state when collapsible.' },
        jsonPath: {
          type: 'string',
          description:
            'JMESPath to the object, inside the data being edited, that this fieldset reads from.',
        },
        dataSource: { $ref: '#/definitions/dataSourceBinding' },
        fieldSetDecorator: {
          type: 'string',
          description:
            "Name of a fieldset decorator registered by the adapter, for example 'multiColumnFieldset'.",
        },
        customProps: { $ref: '#/definitions/customProps' },
      },
    },
    listEditor: {
      type: 'object',
      required: ['type', 'name', 'rowFieldset'],
      additionalProperties: false,
      properties: {
        type: { const: 'fieldSetList' },
        name: { type: 'string', minLength: 1, description: 'Unique within its form.' },
        label: { type: 'string' },
        rowFieldset: {
          $ref: '#/definitions/fieldSet',
          description: 'Describes one row. Each record in the list is edited with these fields.',
        },
        jsonPath: {
          type: 'string',
          description: 'JMESPath to the array of records inside the data being edited.',
        },
        canAddRows: { type: 'boolean' },
        canDeleteRows: { type: 'boolean' },
        minItemsRequired: { type: 'integer', minimum: 0 },
        addButtonLabel: { type: 'string' },
        showHeader: { type: 'boolean', description: 'Show field labels once as a header row.' },
        showBorders: { type: 'boolean' },
        render: { $ref: '#/definitions/condition' },
        decorator: {
          type: 'string',
          description: 'Name of a list editor decorator registered by the adapter.',
        },
      },
    },
    fieldEntry: {
      anyOf: [{ $ref: '#/definitions/inputField' }, { $ref: '#/definitions/divider' }],
    },
    divider: {
      type: 'object',
      required: ['type'],
      additionalProperties: false,
      properties: {
        type: { const: 'divider' },
        style: { enum: ['solid', 'dashed', 'dotted', 'rounded', 'double'] },
        render: { $ref: '#/definitions/condition' },
      },
    },
    inputField: {
      type: 'object',
      required: ['name', 'type'],
      additionalProperties: false,
      properties: {
        name: {
          type: 'string',
          minLength: 1,
          description: 'Key the value is stored under. Unique within its fieldset.',
        },
        type: {
          enum: [
            'text',
            'textbox',
            'password',
            'checkbox',
            'switch',
            'select',
            'radio',
            'buttonSelector',
            'checkList',
            'switchList',
            'staticText',
            'progress',
            'fileUpload',
          ],
          description:
            'text: single line. textbox: multi-line. checkbox/switch: boolean. select/radio/buttonSelector: ' +
            'one of options. checkList/switchList: several of options. staticText/progress: read-only display.',
        },
        label: { type: 'string' },
        placeHolderText: { type: 'string' },
        helpText: { type: 'string' },
        valueType: { enum: ['text', 'email', 'password', 'url', 'search'] },
        required: { type: 'boolean' },
        options: {
          anyOf: [
            {
              type: 'array',
              items: { anyOf: [{ type: 'string' }, { $ref: '#/definitions/inputOption' }] },
            },
            { $ref: '#/definitions/expression' },
          ],
          description:
            'Choices for select, radio, buttonSelector, checkList and switchList: a list, or an expression that yields one.',
        },
        isSelectable: { type: 'boolean' },
        multiSelect: { type: 'boolean' },
        default: { description: 'Value used when the data being edited has none.' },
        value: {
          description:
            'A fixed initial value, or an expression that reads it from the data being edited.',
        },
        disabled: { $ref: '#/definitions/condition' },
        render: {
          $ref: '#/definitions/condition',
          description: 'When false the field is hidden.',
        },
        validator: {
          enum: ['required', 'number', 'string', 'email', 'emailMultiline'],
          description: "Built-in validator. 'number' honours minValue and maxValue.",
        },
        minValue: { type: 'number' },
        maxValue: { type: 'number' },
        dataBindings: {
          type: 'array',
          items: { $ref: '#/definitions/dataSourceBinding' },
        },
        fieldDecorator: {
          type: 'string',
          description:
            "Name of a field decorator registered by the adapter, for example 'horizontalField'.",
        },
        customProps: { $ref: '#/definitions/customProps' },
      },
    },
    inputOption: {
      type: 'object',
      required: ['label', 'value'],
      additionalProperties: false,
      properties: {
        label: { type: 'string' },
        value: {},
        checked: { type: 'boolean' },
        disabled: { type: 'boolean' },
        params: { type: 'object' },
      },
    },
    dataSourceBinding: {
      type: 'object',
      required: ['datasourceId'],
      additionalProperties: false,
      properties: {
        datasourceId: { type: 'string', minLength: 1 },
        targetProperty: {
          type: 'string',
          description: "Property of the field the data is injected into, for example 'options'.",
        },
        jsonPath: { type: 'string' },
        changeMode: { enum: ['replace', 'merge'] },
        mergeOnField: { type: 'string' },
        staticValue: { type: 'object' },
        widgetId: { type: 'string' },
        accessor: { $ref: '#/definitions/dataAccessor' },
        transformers: { type: 'array', items: { type: 'object' } },
      },
    },
    dataAccessor: {
      type: 'object',
      required: ['type'],
      additionalProperties: false,
      properties: {
        type: {
          enum: [0, 1, 2],
          description: '0: use the data as is. 1: read a property. 2: read a JMESPath.',
        },
        jsonPath: { type: 'string' },
        property: { type: 'string' },
      },
    },
    dataSource: {
      type: 'object',
      required: ['id', 'type', 'action', 'resultFormat'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', minLength: 1 },
        type: {
          enum: [0, 1, 2],
          description: '0: API call. 1: static data. 2: aggregate of other calls.',
        },
        action: { type: 'object' },
        resultFormat: {
          enum: [0, 1, 2, 3],
          description: '0: pandas data frame. 1: array of records. 2: object. 3: any.',
        },
        dataBindings: { type: 'array', items: { type: 'object' } },
        accessor: { $ref: '#/definitions/dataAccessor' },
        transformers: { type: 'array', items: { type: 'object' } },
      },
    },
  },
} as const;
