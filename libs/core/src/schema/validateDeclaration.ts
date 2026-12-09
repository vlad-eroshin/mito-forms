import * as JME from 'jmespath';

import type { ComponentRegistry, EditorMetadata } from '../types';
import { DECLARATION_SCHEMA } from './declarationSchema';
import { evaluateSchema } from './jsonSchemaLite';

export type DeclarationError = {
  /** JSON Pointer to the offending value, for example '/forms/0/fieldSets/1/fields/2/type'. */
  path: string;
  /** The schema keyword that failed, or the name of a semantic rule (see README). */
  rule: string;
  message: string;
};

export type DeclarationValidationResult =
  | { valid: true; errors: []; declaration: EditorMetadata }
  | { valid: false; errors: DeclarationError[]; declaration?: undefined };

export type ValidateDeclarationOptions = {
  /**
   * When given, field types and decorator names are also checked against what
   * this registry can render.
   */
  componentRegistry?: ComponentRegistry;
  /**
   * Ids of data sources the host provides outside the declaration. When this or
   * the declaration's own `dataSources` is present, bindings to unknown ids are errors.
   */
  dataSourceIds?: string[];
};

type Json = Record<string, unknown>;

// @types/jmespath omits compile(), which parses without evaluating.
const compileExpression = (JME as unknown as { compile: (expression: string) => unknown }).compile;

const OPTION_FIELD_TYPES = ['select', 'radio', 'buttonSelector', 'checkList'];
const EXPRESSION_PROPS = ['render', 'disabled', 'value', 'options', 'default'];

const isExpression = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('!{') && value.endsWith('}');

/** Rules a JSON Schema cannot express. Runs only on structurally valid declarations. */
const semanticErrors = (
  declaration: Json,
  options: ValidateDeclarationOptions
): DeclarationError[] => {
  const errors: DeclarationError[] = [];
  const add = (path: string, rule: string, message: string) => errors.push({ path, rule, message });

  const registry = options.componentRegistry;
  const customDecorators = registry?.decorators?.customDecorators;
  const declaredSources = ((declaration.dataSources as Json[]) || []).map(ds => ds.id as string);
  const knownSources =
    declaredSources.length > 0 || options.dataSourceIds
      ? new Set([...declaredSources, ...(options.dataSourceIds || [])])
      : undefined;

  const checkExpressions = (item: Json, path: string) => {
    EXPRESSION_PROPS.forEach(prop => {
      const value = item[prop];
      if (!isExpression(value)) return;
      try {
        compileExpression(value.slice(2, -1));
      } catch (e) {
        add(
          `${path}/${prop}`,
          'expression',
          `is not a valid JMESPath expression: ${(e as Error).message}`
        );
      }
    });
  };

  const checkDecorator = (name: unknown, path: string, kind: string) => {
    if (typeof name === 'string' && customDecorators && !customDecorators[name]) {
      add(
        path,
        'unknownDecorator',
        `${kind} decorator '${name}' is not registered; available: ${Object.keys(customDecorators).join(', ')}`
      );
    }
  };

  const checkBinding = (binding: Json, path: string) => {
    if (knownSources && !knownSources.has(binding.datasourceId as string)) {
      add(
        `${path}/datasourceId`,
        'unknownDataSource',
        `refers to data source '${binding.datasourceId}', which is not declared; known: ${[...knownSources].join(', ') || 'none'}`
      );
    }
  };

  const checkFieldSet = (fieldSet: Json, path: string) => {
    checkExpressions(fieldSet, path);
    checkDecorator(fieldSet.fieldSetDecorator, `${path}/fieldSetDecorator`, 'fieldset');
    if (fieldSet.dataSource) checkBinding(fieldSet.dataSource as Json, `${path}/dataSource`);

    const fields = fieldSet.fields as Json[];
    fields.forEach((field, index) => {
      const fieldPath = `${path}/fields/${index}`;
      checkExpressions(field, fieldPath);
      if (field.type === 'divider') return;

      if (fields.findIndex(f => f.type !== 'divider' && f.name === field.name) !== index) {
        add(
          `${fieldPath}/name`,
          'duplicateName',
          `field name '${field.name}' is already used in this fieldset`
        );
      }
      if (registry && !registry.inputFields?.[field.type as string]) {
        add(
          `${fieldPath}/type`,
          'unsupportedFieldType',
          `field type '${field.type}' is not supported by the component registry`
        );
      }
      checkDecorator(field.fieldDecorator, `${fieldPath}/fieldDecorator`, 'field');

      const bindings = (field.dataBindings as Json[]) || [];
      bindings.forEach((binding, i) => checkBinding(binding, `${fieldPath}/dataBindings/${i}`));
      if (
        OPTION_FIELD_TYPES.includes(field.type as string) &&
        field.options === undefined &&
        bindings.length === 0
      ) {
        add(
          fieldPath,
          'missingOptions',
          `a '${field.type}' field needs 'options' or a data binding that supplies them`
        );
      }
      if (
        typeof field.minValue === 'number' &&
        typeof field.maxValue === 'number' &&
        field.minValue > field.maxValue
      ) {
        add(
          `${fieldPath}/minValue`,
          'range',
          `minValue ${field.minValue} is greater than maxValue ${field.maxValue}`
        );
      }
    });
  };

  const forms = declaration.forms as Json[];
  forms.forEach((form, formIndex) => {
    const formPath = `/forms/${formIndex}`;
    if (forms.findIndex(f => f.id === form.id) !== formIndex) {
      add(`${formPath}/id`, 'duplicateId', `form id '${form.id}' is already used by another form`);
    }
    const entries = form.fieldSets as Json[];
    entries.forEach((entry, entryIndex) => {
      const entryPath = `${formPath}/fieldSets/${entryIndex}`;
      if (entries.findIndex(e => e.name === entry.name) !== entryIndex) {
        add(
          `${entryPath}/name`,
          'duplicateName',
          `fieldset name '${entry.name}' is already used in this form`
        );
      }
      if (entry.type === 'fieldSetList') {
        checkExpressions(entry, entryPath);
        checkDecorator(entry.decorator, `${entryPath}/decorator`, 'list editor');
        checkFieldSet(entry.rowFieldset as Json, `${entryPath}/rowFieldset`);
      } else {
        checkFieldSet(entry, entryPath);
      }
    });
  });

  if (
    typeof declaration.activeForm === 'string' &&
    !forms.some(form => form.id === declaration.activeForm)
  ) {
    add(
      '/activeForm',
      'unknownForm',
      `'${declaration.activeForm}' does not match any form id; forms: ${forms.map(f => f.id).join(', ')}`
    );
  }
  return errors;
};

/**
 * Validates an untrusted declaration (an object, or a JSON string such as model
 * output) against the declaration schema and the rules a schema cannot express.
 *
 * On success, `declaration` is safe to hand to `FormEditor`: a copy with
 * `reducersMap` defaulted to `{}` and `$schema` removed.
 */
export const validateDeclaration = (
  input: unknown,
  options: ValidateDeclarationOptions = {}
): DeclarationValidationResult => {
  let candidate = input;
  if (typeof input === 'string') {
    try {
      candidate = JSON.parse(input);
    } catch (e) {
      return {
        valid: false,
        errors: [{ path: '', rule: 'json', message: `is not valid JSON: ${(e as Error).message}` }],
      };
    }
  }

  const schemaIssues = evaluateSchema(DECLARATION_SCHEMA, candidate);
  if (schemaIssues.length > 0) {
    return {
      valid: false,
      errors: schemaIssues.map(({ path, keyword, message }) => ({ path, rule: keyword, message })),
    };
  }

  const errors = semanticErrors(candidate as Json, options);
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const declaration: Json = { ...(candidate as Json), reducersMap: {} };
  delete declaration.$schema;
  return { valid: true, errors: [], declaration: declaration as unknown as EditorMetadata };
};

/** One line per error, ready to show a person or send back to a model for a retry. */
export const formatDeclarationErrors = (errors: DeclarationError[]): string =>
  errors.map(error => `${error.path || '/'} ${error.message}`).join('\n');
