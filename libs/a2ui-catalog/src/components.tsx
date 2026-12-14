/**
 * The catalog's components, drawn with mito-forms' shadcn inputs. The A2UI binder resolves every
 * binding before these run and hands each bound prop a setter (`value` gets `setValue`), so an
 * implementation is a mapping from resolved props to the input mito-forms already has.
 */
import { useId, useState, type FunctionComponent, type ReactNode } from 'react';
import { createComponentImplementation, type ReactComponentImplementation } from '@a2ui/react';
import {
  EditorContext,
  type EditorContextProps,
  type FormInputFieldProps,
  type IconRegistry,
  type InputField,
  type InputFieldType,
  type InputOption,
  type ParamValue,
} from '@mito-forms/core';
import {
  Button as UiButton,
  ButtonSelector,
  CheckList as CheckListInput,
  NumberField as NumberInput,
  RadioList as RadioListInput,
  Selector,
  SliderField,
  SwitchField,
  SwitchList as SwitchListInput,
  TextArea,
  TextField as TextInput,
} from '@mito-forms/shadcn';
import * as Api from './definition';

type ChildRef = string | { id: string; basePath?: string };
type BuildChild = (id: string, basePath?: string) => ReactNode;

const renderChildren = (children: unknown, buildChild: BuildChild) =>
  ((children ?? []) as ChildRef[]).map(child =>
    typeof child === 'string' ? buildChild(child) : buildChild(child.id, child.basePath)
  );

const LABEL = 'text-[12px] font-medium text-foreground';
const HELP = 'text-[12px] leading-snug text-muted-foreground';
const ERROR = 'text-[12px] leading-snug text-destructive';

/**
 * Resolved props as the binder hands them over. Its inferred types fall back to `unknown` for
 * schemas assembled from shared pieces, so the adapter reads the few props it needs loosely.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FieldProps = Record<string, any>;

/** Label, help line and validation messages around an input. */
function Field({
  props,
  inline,
  errorsRef,
  children,
}: {
  props: FieldProps;
  inline?: boolean;
  errorsRef?: React.Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const errors = props.validationErrors ?? [];
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-a2ui-field="">
      {inline ? (
        <div className="flex items-center justify-between gap-3">
          {props.label && <span className={LABEL}>{props.label}</span>}
          {children}
        </div>
      ) : (
        <>
          {props.label && <span className={LABEL}>{props.label}</span>}
          {children}
        </>
      )}
      {props.help && <span className={HELP}>{props.help}</span>}
      {errors.length > 0 && (
        <div ref={errorsRef} role="alert" className={ERROR}>
          {errors.join(' ')}
        </div>
      )}
    </div>
  );
}

/**
 * Draws one mito-forms input from A2UI props. The input gets the same `config`/`value`/`onChange`
 * contract a FormEditor gives it; its change (a one-key map) is unwrapped to the bound setter.
 */
function useInput(
  Input: FunctionComponent<FormInputFieldProps>,
  type: InputFieldType,
  props: FieldProps,
  extra: Partial<InputField> = {}
) {
  const name = useId();
  const config = { name, type, label: props.label ?? '', disabled: props.disabled, ...extra } as InputField;
  return (
    <Input
      config={config}
      value={props.value as ParamValue}
      options={props.options as InputOption[] | undefined}
      isValid={props.isValid !== false}
      validationErrors={props.validationErrors}
      onChange={change => props.setValue?.(change[name] as never)}
    />
  );
}

export type MitoComponentsOptions = {
  /** Icons that options may name, for example column type glyphs. Same registry mito-forms uses. */
  icons?: IconRegistry;
};

/** Builds the implementations. Icons are per application, so the components are made, not exported. */
export function createMitoComponents({ icons = {} }: MitoComponentsOptions = {}) {
  // The dropdown looks its icons up in mito-forms' editor context; there is no FormEditor here.
  const context = {
    dataSources: {},
    contextParams: {},
    componentRegistry: { inputFields: {}, utilityComponents: {}, icons },
    editorState: { formStates: {}, editorResult: {} },
  } as unknown as EditorContextProps;

  const Form = createComponentImplementation(Api.FormApi, ({ props, buildChild }) => (
    <EditorContext.Provider value={context}>
      <div className="flex flex-col gap-4 text-sm text-foreground" data-a2ui-form="">
        {(props.title || props.description) && (
          <div className="flex flex-col gap-1">
            {props.title && <div className="text-[15px] font-semibold">{props.title}</div>}
            {props.description && <div className={HELP}>{props.description}</div>}
          </div>
        )}
        {renderChildren(props.children, buildChild)}
      </div>
    </EditorContext.Provider>
  ));

  const FieldSet = createComponentImplementation(Api.FieldSetApi, ({ props, buildChild }) => {
    const [collapsed, setCollapsed] = useState(!!props.collapsible && !!props.collapsed);
    const columns = props.columns ?? 1;
    return (
      <fieldset className="m-0 min-w-0 rounded-lg border border-border p-0">
        <button
          type="button"
          disabled={!props.collapsible}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(c => !c)}
          className={`flex w-full items-center justify-between gap-2 bg-muted px-3 py-2 text-left text-[12px] font-semibold enabled:cursor-pointer ${
            collapsed ? 'rounded-lg' : 'rounded-t-lg'
          }`}
        >
          <span>{props.title}</span>
          {props.collapsible && <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>}
        </button>
        {!collapsed && (
          <div className="flex flex-col gap-3 p-3">
            {props.description && <div className={HELP}>{props.description}</div>}
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {renderChildren(props.children, buildChild)}
            </div>
          </div>
        )}
      </fieldset>
    );
  });

  const When = createComponentImplementation(Api.WhenApi, ({ props, buildChild }) =>
    props.condition ? <>{renderChildren(props.children, buildChild)}</> : null
  );

  const JUSTIFY = { start: 'justify-start', end: 'justify-end', between: 'justify-between' };
  const Row = createComponentImplementation(Api.RowApi, ({ props, buildChild }) => (
    <div className={`flex flex-wrap items-end gap-2 ${JUSTIFY[(props.align as keyof typeof JUSTIFY) ?? 'start']}`}>
      {renderChildren(props.children, buildChild)}
    </div>
  ));

  const TONE = {
    plain: 'text-foreground',
    muted: 'text-muted-foreground',
    warning: 'rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900',
  };
  const Note = createComponentImplementation(Api.NoteApi, ({ props }) => (
    <p className={`m-0 text-[13px] leading-snug ${TONE[(props.tone as keyof typeof TONE) ?? 'plain']}`}>{props.text}</p>
  ));

  const VARIANT = { primary: 'default', secondary: 'outline', ghost: 'ghost' } as const;
  const Button = createComponentImplementation(Api.ButtonApi, ({ props }) => (
    <UiButton
      type="button"
      size="sm"
      variant={VARIANT[(props.variant as keyof typeof VARIANT) ?? 'primary']}
      disabled={props.disabled === true || props.isValid === false}
      title={props.isValid === false ? props.validationErrors?.join(' ') : undefined}
      onClick={() => (props.action as unknown as () => void)?.()}
    >
      {props.label}
    </UiButton>
  ));

  const TextField = createComponentImplementation(Api.TextFieldApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(props.multiline ? TextArea : TextInput, props.multiline ? 'textbox' : 'text', props, {
        placeHolderText: props.placeholder,
      })}
    </Field>
  ));

  const NumberField = createComponentImplementation(Api.NumberFieldApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(NumberInput, 'number', props, {
        minValue: props.min,
        maxValue: props.max,
        step: props.step,
        placeHolderText: props.placeholder,
      })}
    </Field>
  ));

  const Slider = createComponentImplementation(Api.SliderApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(SliderField, 'slider', props, { minValue: props.min, maxValue: props.max, step: props.step })}
    </Field>
  ));

  const Switch = createComponentImplementation(Api.SwitchApi, ({ props, validationErrorsRef }) => (
    <Field props={props} inline errorsRef={validationErrorsRef}>
      {useInput(SwitchField, 'switch', props)}
    </Field>
  ));

  const Select = createComponentImplementation(Api.SelectApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(Selector, 'select', props, { placeHolderText: props.placeholder })}
    </Field>
  ));

  const Segmented = createComponentImplementation(Api.SegmentedApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(ButtonSelector, 'buttonSelector', props)}
    </Field>
  ));

  const RadioList = createComponentImplementation(Api.RadioListApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(RadioListInput, 'radio', props)}
    </Field>
  ));

  const CheckList = createComponentImplementation(Api.CheckListApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(CheckListInput, 'checkList', props)}
    </Field>
  ));

  const SwitchList = createComponentImplementation(Api.SwitchListApi, ({ props, validationErrorsRef }) => (
    <Field props={props} errorsRef={validationErrorsRef}>
      {useInput(SwitchListInput, 'switchList', props)}
    </Field>
  ));

  const ListEditor = createComponentImplementation(Api.ListEditorApi, ({ props, buildChild, context: ctx }) => {
    // `rows` is a template: the binder resolves it to one child reference per entry of the array.
    const refs = (props.rows ?? []) as { id: string; basePath?: string }[];
    const template = (ctx.componentModel.properties as { rows?: { path?: string } }).rows;
    const path = ctx.dataContext.resolvePath(template?.path ?? '');
    // Read at the moment of the click, so an edit made inside a row is never overwritten.
    const current = () => {
      const value = ctx.dataContext.dataModel.get(path);
      return Array.isArray(value) ? (value as unknown[]) : [];
    };
    const setRows = (next: unknown[]) => ctx.dataContext.dataModel.set(path, next);
    const canAdd = props.maxItems === undefined || refs.length < props.maxItems;
    const canRemove = refs.length > (props.minItems ?? 0);
    return (
      <Field props={props}>
        <div className="flex flex-col gap-2">
          {refs.map((ref, index) => (
            <div key={index} className="flex items-end gap-2" data-a2ui-row="">
              <div className="min-w-0 flex-1">{buildChild(ref.id, ref.basePath)}</div>
              <UiButton
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove row ${index + 1}`}
                disabled={!canRemove}
                onClick={() => setRows(current().filter((__, i) => i !== index))}
              >
                ✕
              </UiButton>
            </div>
          ))}
          <div>
            <UiButton
              type="button"
              size="sm"
              variant="outline"
              disabled={!canAdd}
              onClick={() => setRows([...current(), structuredClone(props.newItem ?? {})])}
            >
              {props.addLabel ?? 'Add'}
            </UiButton>
          </div>
        </div>
      </Field>
    );
  });

  return [
    Form, FieldSet, When, Row, Note, Button, TextField, NumberField, Slider, Switch,
    Select, Segmented, RadioList, CheckList, SwitchList, ListEditor,
  ] as unknown as ReactComponentImplementation[];
}
