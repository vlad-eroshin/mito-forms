import Ajv from 'ajv';
import * as fs from 'fs';
import * as path from 'path';

import type { ComponentRegistry } from '../types';
import { DECLARATION_SCHEMA, DECLARATION_SCHEMA_ID } from './declarationSchema';
import { evaluateSchema } from './jsonSchemaLite';
import { formatDeclarationErrors, validateDeclaration } from './validateDeclaration';

type Json = Record<string, unknown>;

const field = (overrides: Json = {}): Json => ({
  type: 'text',
  name: 'title',
  label: 'Title',
  ...overrides,
});

const declaration = (fields: Json[] = [field()], overrides: Json = {}): Json => ({
  forms: [{ id: 'main', title: 'Main', fieldSets: [{ name: 'general', fields }] }],
  ...overrides,
});

const FIELD = '/forms/0/fieldSets/0/fields/0';

/** [description, input, path of the expected error, expected rule] */
const SCHEMA_VIOLATIONS: [string, unknown, string, string][] = [
  ['a non-object', 42, '', 'type'],
  ['missing forms', {}, '', 'required'],
  ['no forms', { forms: [] }, '/forms', 'minItems'],
  [
    'a form without an id',
    { forms: [{ fieldSets: [{ name: 'a', fields: [] }] }] },
    '/forms/0',
    'required',
  ],
  [
    'a form without fieldsets',
    { forms: [{ id: 'a', fieldSets: [] }] },
    '/forms/0/fieldSets',
    'minItems',
  ],
  ['an unknown field type', declaration([field({ type: 'slider' })]), `${FIELD}/type`, 'enum'],
  ['a field without a name', declaration([{ type: 'text' }]), FIELD, 'required'],
  [
    'a misspelled property',
    declaration([field({ placeholder: 'x' })]),
    FIELD,
    'additionalProperties',
  ],
  ['a label of the wrong type', declaration([field({ label: 5 })]), `${FIELD}/label`, 'type'],
  [
    'a render string that is not an expression',
    declaration([field({ render: 'yes' })]),
    `${FIELD}/render`,
    'pattern',
  ],
  [
    'a function validator',
    declaration([field({ validator: 'phone' })]),
    `${FIELD}/validator`,
    'enum',
  ],
  [
    'an option without a value',
    declaration([field({ type: 'select', options: [{ label: 'A' }] })]),
    `${FIELD}/options/0`,
    'required',
  ],
  [
    'an unknown divider style',
    declaration([{ type: 'divider', style: 'wavy' }]),
    `${FIELD}/style`,
    'enum',
  ],
  ['an unknown displayAs', declaration(undefined, { displayAs: 'wizard' }), '/displayAs', 'enum'],
  [
    'an unknown top-level property',
    declaration(undefined, { resultValidator: 'x' }),
    '',
    'additionalProperties',
  ],
  [
    'a non-empty reducersMap',
    declaration(undefined, { reducersMap: { main: {} } }),
    '/reducersMap',
    'maxProperties',
  ],
  [
    'a list editor without a row fieldset',
    { forms: [{ id: 'a', fieldSets: [{ type: 'fieldSetList', name: 'rows' }] }] },
    '/forms/0/fieldSets/0',
    'required',
  ],
  [
    'a negative minItemsRequired',
    {
      forms: [
        {
          id: 'a',
          fieldSets: [
            {
              type: 'fieldSetList',
              name: 'rows',
              minItemsRequired: -1,
              rowFieldset: { name: 'row', fields: [] },
            },
          ],
        },
      ],
    },
    '/forms/0/fieldSets/0/minItemsRequired',
    'minimum',
  ],
  [
    'a binding without a data source id',
    declaration([field({ dataBindings: [{ targetProperty: 'options' }] })]),
    `${FIELD}/dataBindings/0`,
    'required',
  ],
];

const VALID: [string, unknown][] = [
  ['a minimal declaration', declaration()],
  [
    'every field type',
    declaration(
      [
        'text',
        'textbox',
        'password',
        'checkbox',
        'switch',
        'staticText',
        'progress',
        'fileUpload',
        'switchList',
      ]
        .map(type => field({ type, name: type }))
        .concat(
          ['select', 'radio', 'buttonSelector', 'checkList'].map(type =>
            field({ type, name: type, options: ['a', 'b'] })
          )
        )
    ),
  ],
  [
    'options as objects, strings and an expression',
    declaration([
      field({ type: 'select', name: 'a', options: [{ label: 'One', value: 1 }, 'two'] }),
      field({ type: 'radio', name: 'b', options: '!{lists.choices}' }),
    ]),
  ],
  [
    'conditions and dividers',
    declaration([
      field({ type: 'switch', name: 'advanced' }),
      { type: 'divider', style: 'dashed', render: '!{_STATE.main.general.data.advanced}' },
      field({ name: 'detail', render: '!{_STATE.main.general.data.advanced}', disabled: false }),
    ]),
  ],
  [
    'a list editor, tabs and layout',
    {
      $schema: DECLARATION_SCHEMA_ID,
      title: 'Editor',
      displayAs: 'tabSet',
      activeForm: 'second',
      fieldsLayout: 'twoColumn',
      reducersMap: {},
      forms: [
        {
          id: 'first',
          fieldSets: [
            {
              type: 'fieldSet',
              name: 'a',
              collapsible: true,
              customProps: { columns: 3 },
              fields: [field()],
            },
          ],
        },
        {
          id: 'second',
          jsonPath: 'nested.data',
          fieldSets: [
            {
              type: 'fieldSetList',
              name: 'rows',
              jsonPath: 'items',
              canAddRows: true,
              canDeleteRows: true,
              minItemsRequired: 1,
              showHeader: true,
              rowFieldset: {
                name: 'row',
                fields: [field(), field({ type: 'select', name: 'kind', options: ['x'] })],
              },
            },
          ],
        },
      ],
    },
  ],
  [
    'data sources and bindings',
    declaration(
      [
        field({
          type: 'select',
          name: 'city',
          dataBindings: [
            {
              datasourceId: 'cities',
              targetProperty: 'options',
              accessor: { type: 2, jsonPath: 'items' },
            },
          ],
        }),
      ],
      { dataSources: [{ id: 'cities', type: 1, action: { staticData: [] }, resultFormat: 1 }] }
    ),
  ],
];

describe('declaration schema', () => {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const ajvValidate = ajv.compile(DECLARATION_SCHEMA);

  it('is a valid draft-07 schema under Ajv strict mode', () => {
    expect(typeof ajvValidate).toBe('function');
  });

  it('matches the published JSON file', () => {
    const file = path.join(__dirname, '../../schema/declaration.v1.schema.json');
    const expected = `${JSON.stringify(DECLARATION_SCHEMA, null, 2)}\n`;
    if (process.env.UPDATE_SCHEMA) {
      fs.writeFileSync(file, expected);
    }
    // Regenerate with: UPDATE_SCHEMA=1 pnpm test
    expect(fs.readFileSync(file, 'utf8')).toBe(expected);
  });

  it.each(VALID)('accepts %s', (_name, input) => {
    expect(evaluateSchema(DECLARATION_SCHEMA, input)).toEqual([]);
    expect(ajvValidate(input)).toBe(true);
  });

  it.each(SCHEMA_VIOLATIONS)('rejects %s', (_name, input, expectedPath, expectedRule) => {
    const issues = evaluateSchema(DECLARATION_SCHEMA, input);
    expect(issues).toContainEqual(
      expect.objectContaining({ path: expectedPath, keyword: expectedRule })
    );
    // the built-in evaluator and Ajv must agree on validity
    expect(ajvValidate(input)).toBe(false);
  });

  it('reports one focused error for a wrong field, not one per union branch', () => {
    const issues = evaluateSchema(DECLARATION_SCHEMA, declaration([field({ type: 'slider' })]));
    expect(issues).toHaveLength(1);
  });

  it('suggests the intended property for a near miss', () => {
    const [issue] = evaluateSchema(DECLARATION_SCHEMA, declaration([field({ placeholder: 'x' })]));
    expect(issue.message).toContain("did you mean 'placeHolderText'");
  });
});

describe('validateDeclaration', () => {
  const rulesOf = (input: unknown, options = {}) =>
    validateDeclaration(input, options).errors.map(error => `${error.rule} ${error.path}`);

  it('returns a declaration ready for FormEditor', () => {
    const result = validateDeclaration(declaration(undefined, { $schema: DECLARATION_SCHEMA_ID }));
    expect(result.valid).toBe(true);
    expect(result.declaration.reducersMap).toEqual({});
    expect(result.declaration).not.toHaveProperty('$schema');
    expect(result.declaration.forms[0].id).toBe('main');
  });

  it('does not mutate its input', () => {
    const input = declaration();
    const snapshot = JSON.stringify(input);
    validateDeclaration(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('accepts a JSON string, as produced by a model', () => {
    expect(validateDeclaration(JSON.stringify(declaration())).valid).toBe(true);
  });

  it('reports unparseable JSON instead of throwing', () => {
    const result = validateDeclaration('{"forms": [');
    expect(result.valid).toBe(false);
    expect(result.errors[0].rule).toBe('json');
  });

  it('rejects functions, which cannot be part of a serialized declaration', () => {
    const withReducer = declaration(undefined, {
      reducersMap: { main: { general: (data: object) => data } },
    });
    expect(rulesOf(withReducer)).toEqual(['maxProperties /reducersMap']);
    expect(rulesOf(declaration([field({ validator: () => true })]))).toEqual([
      `enum ${FIELD}/validator`,
    ]);
  });

  it('rejects duplicate form ids, fieldset names and field names', () => {
    const input = {
      forms: [
        {
          id: 'a',
          fieldSets: [
            { name: 'x', fields: [field(), field()] },
            { name: 'x', fields: [] },
          ],
        },
        { id: 'a', fieldSets: [{ name: 'x', fields: [] }] },
      ],
    };
    expect(rulesOf(input)).toEqual([
      'duplicateName /forms/0/fieldSets/0/fields/1/name',
      'duplicateName /forms/0/fieldSets/1/name',
      'duplicateId /forms/1/id',
    ]);
  });

  it('allows the same field name in different fieldsets', () => {
    const input = {
      forms: [
        {
          id: 'a',
          fieldSets: [
            { name: 'x', fields: [field()] },
            { name: 'y', fields: [field()] },
          ],
        },
      ],
    };
    expect(validateDeclaration(input).valid).toBe(true);
  });

  it('rejects an activeForm that names no form', () => {
    expect(rulesOf(declaration(undefined, { activeForm: 'other' }))).toEqual([
      'unknownForm /activeForm',
    ]);
  });

  it('rejects expressions that are not valid JMESPath', () => {
    const input = declaration([
      field({ render: '!{_STATE.main.general.data.flag ==}' }),
      field({ name: 'b', value: '!{a.b[}' }),
    ]);
    expect(rulesOf(input)).toEqual([
      `expression ${FIELD}/render`,
      'expression /forms/0/fieldSets/0/fields/1/value',
    ]);
  });

  it('accepts the expression forms the examples use', () => {
    const input = declaration([
      field({ disabled: "!{_STATE.Form1.fieldset2.data.switchList.contains(@, '1')}" }),
      field({ name: 'b', render: "!{_STATE.Form1.fieldset2.data.selector=='2'}" }),
    ]);
    expect(validateDeclaration(input).errors).toEqual([]);
  });

  it('requires options, or a binding that supplies them, on choice fields', () => {
    expect(rulesOf(declaration([field({ type: 'select' })]))).toEqual([`missingOptions ${FIELD}`]);
    expect(
      validateDeclaration(
        declaration([field({ type: 'select', dataBindings: [{ datasourceId: 'x' }] })])
      ).valid
    ).toBe(true);
    // a switch list without options is a single switch
    expect(validateDeclaration(declaration([field({ type: 'switchList' })])).valid).toBe(true);
  });

  it('rejects an inverted number range', () => {
    expect(rulesOf(declaration([field({ minValue: 5, maxValue: 1 })]))).toEqual([
      `range ${FIELD}/minValue`,
    ]);
  });

  it('checks bindings against known data sources only when some are known', () => {
    const bound = declaration([
      field({ type: 'select', dataBindings: [{ datasourceId: 'cities' }] }),
    ]);
    expect(validateDeclaration(bound).valid).toBe(true);
    expect(rulesOf(bound, { dataSourceIds: ['countries'] })).toEqual([
      `unknownDataSource ${FIELD}/dataBindings/0/datasourceId`,
    ]);
    expect(validateDeclaration(bound, { dataSourceIds: ['cities'] }).valid).toBe(true);
  });

  it('checks field types and decorators against a component registry when given one', () => {
    const Component = () => null;
    const componentRegistry = {
      inputFields: { text: Component },
      decorators: { customDecorators: { compactField: Component } },
    } as unknown as ComponentRegistry;
    const input = {
      forms: [
        {
          id: 'a',
          fieldSets: [
            {
              name: 'x',
              fieldSetDecorator: 'cardFieldset',
              fields: [
                field({ fieldDecorator: 'compactField' }),
                field({ name: 'b', type: 'password', fieldDecorator: 'fancy' }),
              ],
            },
          ],
        },
      ],
    };
    expect(validateDeclaration(input).valid).toBe(true);
    expect(rulesOf(input, { componentRegistry })).toEqual([
      'unknownDecorator /forms/0/fieldSets/0/fieldSetDecorator',
      'unsupportedFieldType /forms/0/fieldSets/0/fields/1/type',
      'unknownDecorator /forms/0/fieldSets/0/fields/1/fieldDecorator',
    ]);
  });

  it('validates the row fieldset of a list editor', () => {
    const input = {
      forms: [
        {
          id: 'a',
          fieldSets: [
            {
              type: 'fieldSetList',
              name: 'rows',
              rowFieldset: { name: 'row', fields: [field({ type: 'radio' })] },
            },
          ],
        },
      ],
    };
    expect(rulesOf(input)).toEqual(['missingOptions /forms/0/fieldSets/0/rowFieldset/fields/0']);
  });

  it('formats errors one per line with their location', () => {
    const { errors } = validateDeclaration(
      declaration([field({ type: 'slider' })], { activeForm: 1 })
    );
    const text = formatDeclarationErrors(errors);
    expect(text.split('\n')).toHaveLength(2);
    expect(text).toContain(`${FIELD}/type must be one of "text"`);
  });
});
