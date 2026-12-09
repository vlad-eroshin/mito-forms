import type { EditorMetadata, FieldSetMetadata, ParamsMap, ReducersMap } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import { differs, FIELDSETS, type Control } from './controls';

export const CHART_FORM_ID = 'chartControls';

const asExpression = (condition: string) => `!{${condition}}`;

/**
 * Turn the control list into a mito-forms declaration over the spec.
 *
 * Field values are functions of the spec and every fieldset has a reducer, so the editor rebuilds
 * its form state from the spec after each change instead of keeping its own copy.
 */
export function buildDeclaration(controls: Control[]): EditorMetadata<Spec> {
  const reducers: ReducersMap<Spec>[string] = {};

  const fieldSets: FieldSetMetadata[] = FIELDSETS.map(({ name, title, collapsed }) => {
    const members = controls.filter(c => c.fieldset === name);

    reducers[name] = (spec: Spec, values: ParamsMap) =>
      members.reduce((next, control) => {
        const value = values[control.name];
        if (value === undefined || !differs(value, control.read(spec))) return next;
        return control.write(next, value);
      }, spec);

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
        value: (spec: ParamsMap) => control.read(spec as Spec),
        render: control.render ? asExpression(control.render) : undefined,
      })),
    } as FieldSetMetadata;
  });

  return {
    displayAs: 'onePage',
    forms: [{ id: CHART_FORM_ID, showTitle: false, fieldSets }],
    reducersMap: { [CHART_FORM_ID]: reducers },
  };
}
