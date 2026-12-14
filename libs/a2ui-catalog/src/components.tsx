/**
 * The catalog's components, drawn with mito-forms' shadcn inputs. The A2UI binder resolves every
 * binding before these run and hands each bound prop a setter (`value` gets `setValue`), so an
 * implementation is a mapping from resolved props to the input mito-forms already has.
 */
import { useEffect, useId, useRef, useState, type FunctionComponent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
  Checkbox,
  ButtonSelector,
  CheckList as CheckListInput,
  NumberField as NumberInput,
  RadioList as RadioListInput,
  Selector,
  Slider as UiSlider,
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
      <div
        // A child renders inside a host element with `display: contents`, so the item to size is one level down.
        className={
          props.layout === 'strip'
            ? 'flex items-start gap-3 overflow-x-auto pb-1 text-sm text-foreground [&>*>*]:max-h-[176px] [&>*>*]:w-[230px] [&>*>*]:flex-none [&>*>*]:overflow-y-auto'
            : 'flex flex-col gap-4 text-sm text-foreground'
        }
        data-a2ui-form={props.layout ?? 'stack'}
      >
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
    const dismiss = props.dismiss as unknown as (() => void) | undefined;
    return (
      <fieldset className="m-0 min-w-0 rounded-lg border border-border p-0">
        <div className={`flex items-center gap-1 bg-muted pr-1.5 ${collapsed ? 'rounded-lg' : 'rounded-t-lg'}`}>
          <button
            type="button"
            disabled={!props.collapsible}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(c => !c)}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2 pl-3 pr-1.5 text-left text-[12px] font-semibold enabled:cursor-pointer"
          >
            <span className="truncate">{props.title}</span>
            {props.badge && (
              <span data-a2ui-badge="" className="ml-auto flex flex-none items-center gap-1 text-[10px] font-medium text-[#B45309]">
                <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                {props.badge}
              </span>
            )}
            {props.collapsible && <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>}
          </button>
          {dismiss && (
            <button
              type="button"
              data-a2ui-dismiss=""
              aria-label={`Remove ${props.title}`}
              title={`Remove ${props.title}`}
              onClick={() => dismiss()}
              className="flex size-5 flex-none cursor-pointer items-center justify-center rounded text-[12px] leading-none text-muted-foreground hover:bg-border hover:text-foreground"
            >
              ×
            </button>
          )}
        </div>
        {!collapsed && (
          <div className="flex flex-col gap-3 p-3">
            {props.description && <div className={HELP}>{props.description}</div>}
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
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

  /** A two-ended range on a number line with an optional histogram; numbers and dates both draw with it. */
  type RangeView = {
    props: FieldProps;
    errorsRef: Parameters<typeof Field>[0]['errorsRef'];
    min: number;
    max: number;
    low: number;
    high: number;
    bins: number[];
    disabled: boolean;
    label?: string;
    /** The slider's own step, when values must land on whole units. */
    fine?: number;
    snap: (v: number) => number;
    format: (v: number) => string;
    set: (low: number, high: number) => void;
  };
  function RangeInput(o: RangeView) {
    const { min, max, low, high, bins, snap, format, set } = o;
    const span = max - min || 1;
    const peak = Math.max(1, ...bins);
    // Dragging across the bars brushes a range: from where the pointer went down to where it is now.
    const bars = useRef<HTMLDivElement>(null);
    const anchor = useRef<number | null>(null);
    const valueAt = (clientX: number) => {
      const box = bars.current!.getBoundingClientRect();
      return snap(min + (Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * span));
    };
    const brush = (clientX: number) => {
      const at = valueAt(clientX);
      const from = anchor.current ?? at;
      set(Math.min(from, at), Math.max(from, at));
    };

    return (
      <Field props={o.props} errorsRef={o.errorsRef}>
        <div className="flex flex-col gap-1" data-a2ui-range="">
          {bins.length > 0 && (
            <div
              ref={bars}
              role="presentation"
              title="Drag across the bars to choose a range"
              className={`flex h-10 cursor-crosshair touch-none items-end gap-px select-none ${o.disabled ? 'pointer-events-none opacity-50' : ''}`}
              onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId);
                anchor.current = valueAt(event.clientX);
              }}
              onPointerMove={event => anchor.current !== null && brush(event.clientX)}
              onPointerUp={() => (anchor.current = null)}
              onPointerCancel={() => (anchor.current = null)}
            >
              {bins.map((count, index) => {
                const start = min + (index / bins.length) * span;
                const end = min + ((index + 1) / bins.length) * span;
                const inside = end > low && start < high;
                return (
                  <div
                    key={index}
                    className={`min-w-0 flex-1 rounded-t-[1px] ${inside ? 'bg-primary' : 'bg-border'}`}
                    style={{ height: count === 0 ? 0 : `${Math.max(6, (count / peak) * 100)}%` }}
                  />
                );
              })}
            </div>
          )}
          <UiSlider
            min={min}
            max={max}
            // The slider moves freely in fine steps; `snap` rounds what it reports to the real step.
            step={o.fine ?? span / 1000}
            minStepsBetweenThumbs={0}
            value={[low, high]}
            disabled={o.disabled === true}
            thumbLabel={o.label}
            onValueChange={([nextLow, nextHigh]: number[]) => set(snap(nextLow), snap(nextHigh))}
          />
          <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
            <span data-a2ui-range-low="">{format(low)}</span>
            <span data-a2ui-range-high="">{format(high)}</span>
          </div>
        </div>
      </Field>
    );
  }
  const histogramOf = (value: unknown) =>
    Array.isArray(value) ? (value as unknown[]).map(n => (typeof n === 'number' ? n : 0)) : [];

  const RangeField = createComponentImplementation(Api.RangeFieldApi, ({ props, validationErrorsRef }) => {
    const p = props as FieldProps;
    const min = p.min as number;
    const max = p.max as number;
    const span = max - min || 1;
    // Without a step, use a round one that gives 100 to 1000 stops: 1,000,000 for a span of 300 million.
    const step = (p.step as number | undefined) ?? 10 ** Math.floor(Math.log10(span / 100));
    const clamp = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const low = clamp(p.low, min);
    const high = Math.max(low, clamp(p.high, max));
    const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 });
    const plain = new Intl.NumberFormat(undefined, { maximumFractionDigits: step >= 1 ? 0 : 2 });
    return (
      <RangeInput
        props={p}
        errorsRef={validationErrorsRef}
        min={min}
        max={max}
        low={low}
        high={high}
        bins={histogramOf(p.histogram)}
        disabled={p.disabled === true}
        label={p.label}
        // Stops are multiples of the step, so values read round; the two ends stay exactly min and max.
        snap={v => {
          const stepped = Number((Math.round(v / step) * step).toPrecision(12));
          return stepped <= min ? min : stepped >= max ? max : stepped;
        }}
        format={v => (Math.abs(v) >= 1e6 ? compact.format(v) : plain.format(v))}
        set={(nextLow, nextHigh) => {
          if (nextLow !== low) p.setLow?.(nextLow);
          if (nextHigh !== high) p.setHigh?.(nextHigh);
        }}
      />
    );
  });

  // Days are counted from 1970 so a date range is a number range underneath; no time zones are involved.
  const DAY = 86_400_000;
  const dayNumber = (day: unknown): number | null => {
    const m = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY : null;
  };
  const dayText = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
  const DateRangeField = createComponentImplementation(Api.DateRangeFieldApi, ({ props, validationErrorsRef }) => {
    const p = props as FieldProps;
    const min = dayNumber(p.min) ?? 0;
    const max = Math.max(min, dayNumber(p.max) ?? min);
    const clamp = (v: unknown, fallback: number) => Math.min(max, Math.max(min, dayNumber(v) ?? fallback));
    const low = clamp(p.low, min);
    const high = Math.max(low, clamp(p.high, max));
    return (
      <RangeInput
        props={p}
        errorsRef={validationErrorsRef}
        min={min}
        max={max}
        low={low}
        high={high}
        bins={histogramOf(p.histogram)}
        disabled={p.disabled === true}
        label={p.label}
        fine={1}
        snap={v => Math.min(max, Math.max(min, Math.round(v)))}
        format={dayText}
        set={(nextLow, nextHigh) => {
          if (nextLow !== low) p.setLow?.(dayText(nextLow));
          if (nextHigh !== high) p.setHigh?.(dayText(nextHigh));
        }}
      />
    );
  });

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

  const MultiSelect = createComponentImplementation(Api.MultiSelectApi, ({ props, validationErrorsRef }) => {
    const p = props as FieldProps;
    const all = (p.options ?? []) as InputOption[];
    const chosen = new Set(Array.isArray(p.value) ? (p.value as unknown[]).map(String) : []);
    // Kept in the options' order, whatever order they were ticked in.
    const write = (next: Set<string>) => p.setValue?.(all.map(o => String(o.value)).filter(v => next.has(v)));
    const picked = all.filter(o => chosen.has(String(o.value)));
    const summary =
      picked.length === 0
        ? (p.placeholder ?? 'None')
        : picked.length === all.length && all.length > 1
          ? `All ${all.length}`
          : picked.length <= 2
            ? picked.map(o => o.label).join(', ')
            : `${picked.length} of ${all.length}`;

    const listId = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const [box, setBox] = useState<{ left: number; top: number; width: number } | null>(null);
    const close = () => setBox(null);
    const open = () => {
      const r = trigger.current!.getBoundingClientRect();
      setBox({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 180) });
    };
    // The list is drawn at the top of the page, so a scrolling or clipping parent cannot cut it off.
    // It closes on a click elsewhere, on Escape, and when the button moves under it.
    useEffect(() => {
      if (!box) return;
      const outside = (event: Event) => {
        const target = event.target as Node;
        if (!list.current?.contains(target) && !trigger.current?.contains(target)) close();
      };
      const key = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        close();
        trigger.current?.focus();
      };
      // Only a scroll that moves the button matters; a chart redrawing elsewhere must not close the list.
      const moved = (event: Event) => {
        const target = event.target as Node;
        if (target === document || target.contains(trigger.current)) close();
      };
      document.addEventListener('pointerdown', outside);
      document.addEventListener('keydown', key);
      window.addEventListener('scroll', moved, true);
      window.addEventListener('resize', close);
      return () => {
        document.removeEventListener('pointerdown', outside);
        document.removeEventListener('keydown', key);
        window.removeEventListener('scroll', moved, true);
        window.removeEventListener('resize', close);
      };
    }, [box]);

    return (
      <Field props={p} errorsRef={validationErrorsRef}>
        <button
          ref={trigger}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={box !== null}
          aria-controls={box ? listId : undefined}
          aria-label={p.label ? `${p.label}: ${summary}` : undefined}
          disabled={p.disabled === true}
          onClick={() => (box ? close() : open())}
          data-a2ui-multiselect=""
          className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 ${
            p.isValid === false ? 'border-destructive' : 'border-input'
          }`}
        >
          <span className={`truncate ${picked.length === 0 ? 'text-muted-foreground' : ''}`}>{summary}</span>
          <span aria-hidden="true" className="text-[10px] text-muted-foreground">▾</span>
        </button>
        {box &&
          createPortal(
            <div
              ref={list}
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              style={{ position: 'fixed', left: box.left, top: box.top, minWidth: box.width, zIndex: 1000 }}
              className="flex max-h-[280px] flex-col overflow-y-auto rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md"
            >
              <div className="flex gap-1 border-b border-border px-1 pb-1 text-[11px]">
                <button type="button" className="cursor-pointer rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent" onClick={() => write(new Set(all.filter(o => !o.disabled).map(o => String(o.value))))}>
                  Select all
                </button>
                <button type="button" className="cursor-pointer rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent" onClick={() => write(new Set())}>
                  Clear
                </button>
              </div>
              {all.map(o => {
                const value = String(o.value);
                const on = chosen.has(value);
                return (
                  <label
                    key={value}
                    role="option"
                    aria-selected={on}
                    className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-accent ${o.disabled ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    <Checkbox
                      checked={on}
                      disabled={o.disabled}
                      onCheckedChange={(checked: boolean | 'indeterminate') => {
                        const next = new Set(chosen);
                        if (checked === true) next.add(value);
                        else next.delete(value);
                        write(next);
                      }}
                    />
                    <span className="truncate">{o.label}</span>
                  </label>
                );
              })}
            </div>,
            document.body
          )}
      </Field>
    );
  });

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
    Form, FieldSet, When, Row, Note, Button, TextField, NumberField, Slider, RangeField, DateRangeField, Switch,
    Select, Segmented, RadioList, CheckList, MultiSelect, SwitchList, ListEditor,
  ] as unknown as ReactComponentImplementation[];
}
