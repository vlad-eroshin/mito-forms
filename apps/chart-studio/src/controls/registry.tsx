import { createContext, useContext, type FunctionComponent } from 'react';
import type {
  FieldsetProps,
  FormInputFieldProps,
  InputFieldLayoutProps,
  InputOption,
} from '@mito-forms/core';
import { createShadcnComponentRegistry } from '@mito-forms/shadcn';

const LABEL = 'text-[11px] font-medium uppercase tracking-[0.05em] text-muted-foreground';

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
  <fieldset className="m-0 min-w-0 border-0 border-t border-border p-0 py-3 first:border-t-0 first:pt-0">
    {legend &&
      (collapsible ? (
        <button
          type="button"
          onClick={onCollapse}
          aria-expanded={!collapsed}
          className="flex w-full cursor-pointer items-center justify-between rounded-sm text-left text-[13px] font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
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
            className={`text-faint transition-transform ${collapsed ? '-rotate-90' : ''}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      ) : (
        <div className="text-[13px] font-semibold text-foreground">{legend}</div>
      ))}
    {!collapsed && <div className="mt-3 flex flex-col gap-3">{children}</div>}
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
