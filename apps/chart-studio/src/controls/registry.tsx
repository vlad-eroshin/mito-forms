import { createContext, useContext, useEffect, useRef, type FunctionComponent } from 'react';
import type {
  FieldsetProps,
  FormInputFieldProps,
  IconProps,
  IconRegistry,
  InputFieldLayoutProps,
  InputOption,
} from '@mito-forms/core';
import { createShadcnComponentRegistry } from '@mito-forms/shadcn';

const LABEL = 'text-[12px] leading-tight text-muted-foreground';

/**
 * Section heading: a hairline across the full width of the panel and a heavier line of text, so
 * sections read as blocks without a band of colour behind each one.
 */
const SECTION =
  '-mx-3 flex items-center border-t border-border px-3 pt-2.5 pb-1.5 text-[12px] font-semibold text-foreground';

/** Names of the controls whose value the model set most recently. Supplied by the app. */
export const ModelChangedContext = createContext<ReadonlySet<string>>(new Set());

/**
 * What the contextual editor's sections can do beyond folding: remember that they were folded, and be
 * taken out whole. Both go by the fieldset's name. Null in the full editor, whose sections do neither.
 */
export type SectionActions = {
  onFold: (name: string, collapsed: boolean) => void;
  onRemove: (name: string) => void;
  /** How many options the section holds back, and whether they are showing. Null when it holds none back. */
  more: (name: string) => { count: number; on: boolean } | null;
  onMore: (name: string) => void;
};
export const SectionContext = createContext<SectionActions | null>(null);

/**
 * What has just arrived in the contextual editor, so it can be seen arriving: new sections by fieldset
 * name with their place in the sequence, and new rows by control name. Empty the rest of the time.
 */
export type Arrival = {
  sections: ReadonlyMap<string, number>;
  /** Sections that were already there and gained rows; they are tinted rather than slid in. */
  grown: ReadonlyMap<string, number>;
  rows: ReadonlySet<string>;
};
export const NO_ARRIVAL: Arrival = { sections: new Map(), grown: new Map(), rows: new Set() };
export const ArrivalContext = createContext<Arrival>(NO_ARRIVAL);

/** Takes a row out of the contextual editor, by its control name. Supplied by the app. */
export const RemoveControlContext = createContext<(path: string) => void>(() => {});

/**
 * One control on one row, as in a property inspector: the label on the left, the input on the
 * right. A switch keeps its own width and gives the rest to the label; a control marked `wide`
 * (the mark picker, with four choices) takes a row of its own under its label.
 */
const StudioField: FunctionComponent<InputFieldLayoutProps> = ({ id, label, controlElement, customProps }) => {
  const byModel = useContext(ModelChangedContext).has(String(customProps?.control ?? ''));
  const layout = String(customProps?.layout ?? 'row');
  const removeControl = useContext(RemoveControlContext);
  const arriving = useContext(ArrivalContext).rows.has(String(customProps?.control ?? '')) ? ' studio-arrive-row' : '';
  const removable = typeof customProps?.removable === 'string' ? customProps.removable : null;
  const remove = removable && (
    <button
      type="button"
      onClick={() => removeControl(removable)}
      aria-label={`Remove the ${label} control`}
      title="Take this out of the contextual editor. The chart keeps its value."
      className="flex-none cursor-pointer rounded px-1 text-[13px] leading-none text-faint opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100"
    >
      ×
    </button>
  );
  const heading = label && (
    <div className={`flex min-w-0 items-center gap-1.5 ${layout === 'row' ? 'w-[92px] flex-none' : 'flex-1'}`}>
      {byModel && (
        <span
          role="img"
          aria-label="set by model"
          title="The model set this. Changing it yourself makes it yours again."
          className="size-1.5 flex-none rounded-full bg-edited"
        />
      )}
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
    </div>
  );
  if (layout === 'wide') {
    return (
      <div className={`group/row flex flex-col gap-1${arriving}`} data-by-model={byModel || undefined}>
        <div className="flex items-center">
          {heading}
          {remove}
        </div>
        {controlElement}
      </div>
    );
  }
  return (
    <div className={`group/row flex min-h-7 items-center gap-2${arriving}`} data-by-model={byModel || undefined}>
      {heading}
      <div className={layout === 'toggle' ? 'flex flex-none items-center' : 'min-w-0 flex-1'}>{controlElement}</div>
      {remove}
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
  config,
}) => {
  const section = useContext(SectionContext);
  const name = config?.name ?? '';
  // "X axis · Horsepower": the element, then the column it is bound to, set apart.
  const [element, bound] = (legend ?? '').split(' · ');
  const more = section?.more(name) ?? null;
  // A section that has just been added comes in after the ones before it, so the eye catches it.
  const arrival = useContext(ArrivalContext);
  const order = arrival.sections.get(name);
  const grew = arrival.grown.get(name);
  const self = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (order === 0) self.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [order]);
  return (
    <fieldset
      ref={self}
      className={`m-0 -mt-px min-w-0 border-0 p-0${order !== undefined ? ' studio-arrive' : grew !== undefined ? ' studio-arrive-row' : ''}`}
      style={order !== undefined || grew !== undefined ? { animationDelay: `${(order ?? grew ?? 0) * 300}ms` } : undefined}
      data-arriving={order === undefined ? undefined : order}
    >
      {legend &&
        (collapsible ? (
          <div className={`${SECTION} group/section w-[calc(100%+1.5rem)] gap-1 hover:bg-muted`}>
            <button
              type="button"
              onClick={() => {
                section?.onFold(name, !collapsed);
                onCollapse?.();
              }}
              aria-expanded={!collapsed}
              className="-my-1.5 flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/30"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden="true"
                className={`flex-none text-muted-foreground transition-transform ${collapsed ? '-rotate-90' : ''}`}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
              <span className="flex-none">{element}</span>
              {bound && <span className="min-w-0 truncate font-normal text-muted-foreground">{bound}</span>}
            </button>
            {section && (
              <button
                type="button"
                onClick={() => section.onRemove(name)}
                aria-label={`Remove the ${element} section`}
                title="Take this section out of the contextual editor. The chart keeps its values."
                className="flex-none cursor-pointer rounded px-1 text-[13px] font-normal leading-none text-faint opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover/section:opacity-100"
              >
                ×
              </button>
            )}
          </div>
        ) : (
          <div className={SECTION}>{legend}</div>
        ))}
      {!collapsed && (
        <div className="flex flex-col gap-1.5 py-2">
          {children}
          {more && (
            <label className="mt-0.5 flex min-h-7 cursor-pointer items-center gap-2 border-t border-dashed border-border pt-1.5 text-[11.5px] text-muted-foreground">
              <span className="min-w-0 flex-1">
                More options
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={more.on}
                aria-label={`More ${element} options`}
                onClick={() => section?.onMore(name)}
                className={`relative h-[18px] w-8 flex-none cursor-pointer rounded-full outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30 ${more.on ? 'bg-[var(--primary)]' : 'bg-border'}`}
              >
                <span className={`absolute top-0.5 size-3.5 rounded-full bg-white shadow transition-[left] ${more.on ? 'left-4' : 'left-0.5'}`} />
              </button>
            </label>
          )}
        </div>
      )}
    </fieldset>
  );
};

/** Segmented control, as drawn in the design. */
const Segmented: FunctionComponent<FormInputFieldProps> = ({ config, value, onChange, options }) => {
  // More choices than fit on one line without cutting their names go on two, four to a line.
  const wraps = ((options as InputOption[] | undefined)?.length ?? 0) > 5;
  return (
  <div
    className={`gap-0.5 rounded-lg bg-muted p-0.5 ${wraps ? 'grid grid-cols-4' : 'flex'}`}
    role="group"
    aria-label={config.label}
  >
    {(options as InputOption[] | undefined)?.map((option, index) => {
      const selected = option.value === value;
      return (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={selected}
          onClick={() => onChange({ [config.name]: option.value })}
          className={[
            `h-6 min-w-0 flex-auto cursor-pointer truncate rounded-md text-xs transition-colors ${wraps ? 'px-0.5' : 'px-1.5'}`,
            selected
              ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]'
              : 'text-muted-foreground hover:text-foreground',
          ].join(' ')}
        >
          {option.label}
        </button>
      );
    })}
  </div>
  );
};

/** One stroked glyph on the adapter's icon grid, in the app's accent colour. */
const glyph =
  (path: string): FunctionComponent<IconProps> =>
  ({ className }) => (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`text-primary ${className ?? ''}`}
    >
      <path d={path} />
    </svg>
  );

/** Column type icons, named after Vega-Lite's field types so a column's `type` is its icon name. */
export const COLUMN_TYPE_ICONS: IconRegistry = {
  quantitative: glyph('M9 4L7 20M17 4l-2 16M4 9h16M3 15h16'),
  nominal: glyph('M3 18l4.5-12h1L13 18M4.7 14h6.6M21 18v-5a2.5 2.5 0 00-5 0v2.5a2.5 2.5 0 005 0'),
  ordinal: glyph('M10 6h11M10 12h11M10 18h11M4 5l1-1v4M3.5 16.5a1.25 1.25 0 112.3.7L3.5 20H6'),
  temporal: glyph('M4 7a2 2 0 012-2h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 10h16M8 3v4M16 3v4'),
};

export const studioRegistry = createShadcnComponentRegistry({
  icons: COLUMN_TYPE_ICONS,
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
