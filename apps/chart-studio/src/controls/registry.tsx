import { createContext, useContext, type FunctionComponent } from 'react';
import type {
  FieldsetProps,
  FormInputFieldProps,
  InputFieldLayoutProps,
  InputOption,
} from '@mito-forms/core';
import { createShadcnComponentRegistry } from '@mito-forms/shadcn';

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
          className={`${SECTION} w-[calc(100%+2rem)] cursor-pointer justify-between text-left outline-none hover:bg-[#EEEDEB] focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/30`}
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
            selected ? 'bg-primary font-medium text-primary-foreground' : 'bg-card text-[#57534E] hover:bg-muted',
          ].join(' ')}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

export const studioRegistry = createShadcnComponentRegistry({
  inputFields: { buttonSelector: Segmented },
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
