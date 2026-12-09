import { createContext, useContext, type FunctionComponent, type JSX } from 'react';
import type {
  FieldsetProps,
  FormInputFieldProps,
  InputFieldLayoutProps,
  InputOption,
} from '@mito-forms/core';
import { getFieldId } from '@mito-forms/core';
import {
  createShadcnComponentRegistry,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mito-forms/shadcn';

const LABEL = 'text-[11px] font-medium uppercase tracking-[0.05em] text-muted-foreground';

/**
 * Section heading: a tinted band across the full width of the panel, so sections read as blocks
 * and cannot be mistaken for the field labels inside them.
 */
const SECTION =
  '-mx-4 flex items-center border-y border-border bg-muted px-4 py-2 text-[12px] font-semibold text-foreground';

/** Names of the controls whose value the model set most recently. Supplied by the app. */
export const ModelChangedContext = createContext<ReadonlySet<string>>(new Set());

const StudioField: FunctionComponent<InputFieldLayoutProps> = ({ id, label, controlElement, customProps }) => {
  const byModel = useContext(ModelChangedContext).has(String(customProps?.control ?? ''));
  return (
    <div className="flex flex-col gap-1.5" data-by-model={byModel || undefined}>
      {label && (
        <div className="flex items-center gap-1.5">
          <label htmlFor={id} className={LABEL}>
            {label}
          </label>
          {byModel && (
            <span
              className="flex items-center gap-1 text-[10px] font-medium text-[#B45309]"
              title="The model set this. Changing it yourself makes it yours again."
            >
              <span className="size-1.5 rounded-full bg-edited" aria-hidden="true" />
              set by model
            </span>
          )}
        </div>
      )}
      {controlElement}
    </div>
  );
};

/** Section of the controls panel. The heading is a button that folds the section away. */
const StudioFieldset: FunctionComponent<FieldsetProps> = ({
  legend,
  children,
  collapsible,
  collapsed,
  onCollapse,
}) => (
  <fieldset className="m-0 -mt-px min-w-0 border-0 p-0">
    {legend &&
      (collapsible ? (
        <button
          type="button"
          onClick={onCollapse}
          aria-expanded={!collapsed}
          className={`${SECTION} w-[calc(100%+2rem)] cursor-pointer justify-between text-left outline-none hover:bg-panel focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/30`}
        >
          {legend}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className={`text-muted-foreground transition-transform ${collapsed ? '-rotate-90' : ''}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      ) : (
        <div className={SECTION}>{legend}</div>
      ))}
    {!collapsed && <div className="flex flex-col gap-3 pt-3 pb-4">{children}</div>}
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
            selected ? 'bg-primary font-medium text-primary-foreground' : 'bg-card text-strong hover:bg-muted',
          ].join(' ')}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

const TYPE_ICON: Record<string, { title: string; glyph: JSX.Element }> = {
  quantitative: { title: 'Number', glyph: <path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" /> },
  nominal: {
    title: 'Text',
    glyph: <path d="M3 18l4.5-12h1L13 18M4.7 14h6.6M21 18v-5a2.5 2.5 0 00-5 0v2.5a2.5 2.5 0 005 0" />,
  },
  ordinal: { title: 'Ordered category', glyph: <path d="M10 6h11M10 12h11M10 18h11M4 5l1-1v4M3.5 16.5a1.25 1.25 0 112.3.7L3.5 20H6" /> },
  temporal: { title: 'Date', glyph: <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 10h16M8 3v4M16 3v4" /> },
};

/** Small mark for the kind of column an option is. An empty slot keeps the other options aligned. */
function TypeIcon({ type }: { type?: string }) {
  const icon = type ? TYPE_ICON[type] : undefined;
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={icon ? 'img' : undefined}
      aria-label={icon?.title}
      aria-hidden={icon ? undefined : true}
      className="flex-none text-primary"
    >
      {icon?.glyph}
    </svg>
  );
}

/**
 * The adapter's dropdown, plus a type icon in front of options that are columns (those carrying
 * `params.type`). Dropdowns without column options look exactly as before.
 */
const StudioSelect: FunctionComponent<FormInputFieldProps> = ({ config, value, onChange, options, fieldIndex }) => {
  const inputId = getFieldId(config, fieldIndex);
  const list = ((options as InputOption[] | undefined) ?? []).filter(option => typeof option === 'object');
  const typed = list.some(option => option.params?.type);
  return (
    <Select
      value={value !== undefined && value !== null ? `${value}` : ''}
      onValueChange={(next: string) => onChange({ [config.name]: next })}
      disabled={config.disabled}
    >
      <SelectTrigger id={inputId} data-testid={inputId} className="w-full">
        <SelectValue placeholder={config.placeHolderText || 'Select an option'} />
      </SelectTrigger>
      <SelectContent>
        {list.map(option => (
          <SelectItem key={String(option.value)} value={`${option.value}`} disabled={option.disabled}>
            {typed ? (
              <span className="flex items-center gap-2">
                <TypeIcon type={option.params?.type as string | undefined} />
                {option.label}
              </span>
            ) : (
              option.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export const studioRegistry = createShadcnComponentRegistry({
  inputFields: { buttonSelector: Segmented, select: StudioSelect },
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
