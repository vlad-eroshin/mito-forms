import { useEffect, useState, type FunctionComponent } from 'react';
import type {
  FieldsetProps,
  FormInputFieldProps,
  InputFieldLayoutProps,
  InputOption,
} from '@mito-forms/core';
import { createShadcnComponentRegistry, TextField } from '@mito-forms/shadcn';

const LABEL = 'text-[11px] font-medium uppercase tracking-[0.05em] text-muted-foreground';

const StudioField: FunctionComponent<InputFieldLayoutProps> = ({ id, label, controlElement }) => (
  <div className="flex flex-col gap-1.5">
    {label && (
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
    )}
    {controlElement}
  </div>
);

const StudioFieldset: FunctionComponent<FieldsetProps> = ({ legend, children }) => (
  <fieldset className="m-0 min-w-0 border-0 border-t border-muted p-0 pt-3 first:border-t-0 first:pt-0">
    {legend && <div className="mb-3 text-[13px] font-semibold text-foreground">{legend}</div>}
    <div className="flex flex-col gap-3">{children}</div>
  </fieldset>
);

/** Segmented control, as drawn in the design. */
const Segmented: FunctionComponent<FormInputFieldProps> = ({ config, value, onChange, options }) => (
  <div className="flex overflow-hidden rounded-[7px] border border-border" role="group" aria-label={config.label}>
    {(options as InputOption[] | undefined)?.map((option, index) => {
      const selected = option.value === value;
      return (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={selected}
          onClick={() => onChange({ [config.name]: option.value })}
          className={[
            'flex-1 cursor-pointer py-[7px] text-xs',
            index > 0 ? 'border-l border-border' : '',
            selected ? 'bg-primary font-medium text-primary-foreground' : 'bg-card text-[#57534E] hover:bg-muted',
          ].join(' ')}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

type SliderProps = { min: number; max: number; step: number; fallback: number };

/**
 * Text input for the registry's `text` type. Plain fields go to the adapter's TextField. Fields
 * flagged `numeric` keep the characters being typed as a draft and commit on blur or Enter, so a
 * half-typed "0." is not rewritten by the spec round-trip; the draft is dropped whenever the spec
 * value changes. With `slider` the value is a range input and commits as it moves.
 */
const StudioText: FunctionComponent<FormInputFieldProps> = props => {
  const { config, value, onChange } = props;
  const numeric = !!config.customProps?.numeric;
  const slider = config.customProps?.slider as SliderProps | undefined;
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [value]);

  if (!numeric) return <TextField {...props} />;

  if (slider) {
    const current = value === '' || value === null || value === undefined ? slider.fallback : Number(value);
    return (
      <div className="flex items-center gap-3">
        <input
          type="range"
          id={`text-${config.name}-0`}
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={current}
          onChange={e => onChange({ [config.name]: Number(e.target.value) })}
          className="h-1 flex-1 cursor-pointer accent-primary"
        />
        <span className="w-8 text-right font-mono text-xs">{current.toFixed(2)}</span>
      </div>
    );
  }

  const commit = () => {
    if (draft !== null && draft !== String(value ?? '')) onChange({ [config.name]: draft.trim() });
    setDraft(null);
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      id={`text-${config.name}-0`}
      value={draft ?? String(value ?? '')}
      placeholder={config.placeHolderText}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => e.key === 'Enter' && commit()}
      className="h-9 w-full rounded-md border border-input bg-card px-3 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
    />
  );
};

export const studioRegistry = createShadcnComponentRegistry({
  inputFields: { text: StudioText, buttonSelector: Segmented },
  decorators: {
    defaultFieldDecorator: StudioField,
    defaultFieldsetDecorator: StudioFieldset,
    // The registry types custom decorators as prop-less components.
    customDecorators: {
      compactField: StudioField as FunctionComponent,
      columnFieldset: StudioFieldset as FunctionComponent,
    },
  },
});
