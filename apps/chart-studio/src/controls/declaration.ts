import type { EditorMetadata, FieldSetMetadata, InputOption, ParamsMap, ReducersMap } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import { differs, FIELDSETS, type Control, type ControlFieldset } from './controls';

export const CHART_FORM_ID = 'chartControls';

/** How the field decorator lays a control out. See `StudioField`. */
const layoutOf = ({ field }: Control): 'row' | 'toggle' | 'wide' => {
  if (field.type === 'switch') return 'toggle';
  // Beside a label there is room for about fifteen characters of choices: "Linear Log Sqrt" fits,
  // four marks or "Stacked 100% Overlaid" do not.
  const choices = (field.options ?? []) as InputOption[];
  if (field.type === 'buttonSelector' && choices.reduce((n, o) => n + String(o.label).length, 0) > 15) return 'wide';
  return 'row';
};

const asExpression = (condition: string) => `!{${condition}}`;

/**
 * Turn the control list into a mito-forms declaration over the spec.
 *
 * Declared controls are emitted as plain fields: their `dataPath` tells mito-forms where to read
 * and write, so they need no code here. Only the controls with real logic get a `value` function
 * and a share of the fieldset's reducer.
 */
export function buildDeclaration(
  controls: Control[],
  options: { removable?: boolean; fieldsets?: ControlFieldset[] } = {}
): EditorMetadata<Spec> {
  const reducers: ReducersMap<Spec>[string] = {};

  const used = (options.fieldsets ?? FIELDSETS).filter(({ name }) => controls.some(c => c.fieldset === name));
  const fieldSets: FieldSetMetadata[] = used.map(({ name, title, collapsed }) => {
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
      fields: members.flatMap(control => [
        ...(control.dividerBefore
          ? [{ type: 'divider' as const, style: 'dashed' as const, render: control.render ? asExpression(control.render) : undefined }]
          : []),
        {
        ...control.field,
        name: control.name,
        // Lets the field decorator tell which control it is drawing.
        // and how to lay it out: a switch beside its label, long choices on their own row.
        customProps: {
          control: control.name,
          layout: layoutOf(control),
          // A row of the contextual editor can be taken out again; the decorator draws the ×.
          ...(options.removable ? { removable: control.name } : {}),
        },
        ...(control.declared ? {} : { value: (spec: ParamsMap) => control.read(spec as Spec) }),
        render: control.render ? asExpression(control.render) : undefined,
        },
      ]),
    } as FieldSetMetadata;
  });

  return {
    displayAs: 'onePage',
    forms: [{ id: CHART_FORM_ID, showTitle: false, fieldSets }],
    reducersMap: Object.keys(reducers).length > 0 ? { [CHART_FORM_ID]: reducers } : {},
  };
}
