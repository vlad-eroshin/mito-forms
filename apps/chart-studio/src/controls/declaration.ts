import type { EditorMetadata, FieldSetMetadata, ParamsMap, ReducersMap } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import { differs, FIELDSETS, type Control } from './controls';

export const CHART_FORM_ID = 'chartControls';

const asExpression = (condition: string) => `!{${condition}}`;

/**
 * Turn the control list into a mito-forms declaration over the spec.
 *
 * Declared controls are emitted as plain fields: their `dataPath` tells mito-forms where to read
 * and write, so they need no code here. Only the controls with real logic get a `value` function
 * and a share of the fieldset's reducer.
 */
export function buildDeclaration(controls: Control[]): EditorMetadata<Spec> {
  const reducers: ReducersMap<Spec>[string] = {};

  const fieldSets: FieldSetMetadata[] = FIELDSETS.map(({ name, title, collapsed }) => {
    const members = controls.filter(c => c.fieldset === name);
    const coded = members.filter(c => !c.declared);

    if (coded.length > 0) {
      // Runs after mito-forms has written the declared fields, so `spec` already holds those.
      reducers[name] = (spec: Spec, values: ParamsMap) =>
        coded.reduce((next, control) => {
          const value = values[control.name];
          if (value === undefined || !differs(value, control.read(spec))) return next;
          return control.write(next, value);
        }, spec);
    }

    // A fieldset whose controls are all conditional disappears when none of them applies.
    const allConditional = members.every(c => c.render);
    return {
      name,
      title,
      collapsible: true,
      collapsed,
      render: allConditional
        ? asExpression(members.map(c => `(${c.render})`).join(' || '))
        : undefined,
      fields: members.map(control => ({
        ...control.field,
        name: control.name,
        // Lets the field decorator tell which control it is drawing.
        customProps: { control: control.name },
        ...(control.declared ? {} : { value: (spec: ParamsMap) => control.read(spec as Spec) }),
        render: control.render ? asExpression(control.render) : undefined,
      })),
    } as FieldSetMetadata;
  });

  return {
    displayAs: 'onePage',
    forms: [{ id: CHART_FORM_ID, showTitle: false, fieldSets }],
    reducersMap: Object.keys(reducers).length > 0 ? { [CHART_FORM_ID]: reducers } : {},
  };
}
