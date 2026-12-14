import { useEffect, useMemo, useRef } from 'react';
import { A2uiSurface } from '@a2ui/react';
import type { FilterModel, FilterPanelState } from '../filters/filters';
import { REMOVE_ACTION, withMarks } from '../filters/filterMessages';
import { FILTER_SURFACE_ID, processFilterMessages } from './filterSurface';

/**
 * The agent's filter panel: its A2UI messages, drawn by the official renderer with the mito-forms
 * catalog. The person's edits land in the surface's data model and are handed up as they happen;
 * nothing goes back to the agent.
 */
export default function FilterPanel({
  panel,
  histograms,
  marks,
  onChange,
  onRemove,
}: {
  panel: FilterPanelState;
  /** Row counts per filter, which the app provides at /histograms for range inputs to draw. */
  histograms: (number[] | null)[];
  /** The mark beside each filter's title, by position; empty for none. The app provides it at /marks. */
  marks: string[];
  onChange: (model: FilterModel) => void;
  /** The person pressed the × on the filter at this position. */
  onRemove: (index: number) => void;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;
  // The messages are the identity of a panel; edits change `panel.model` and must not rebuild it.
  const start = useRef(panel.model);
  const built = useMemo(() => {
    const result = processFilterMessages(withMarks(panel.messages), message => {
      // The only thing the surface ever sends out is a filter's ×; it goes to the app, not the agent.
      const found = /"name":"([^"]+)"/.exec(JSON.stringify(message))?.[1];
      const index = /"index":(\d+)/.exec(JSON.stringify(message))?.[1];
      if (found === REMOVE_ACTION && index !== undefined) onRemoveRef.current(Number(index));
    });
    const surface = result.processor.model.surfacesMap.get(FILTER_SURFACE_ID);
    // A panel restored after a reload opens on the values it was left with, not the agent's.
    surface?.dataModel.set('/', structuredClone(start.current));
    surface?.dataModel.set('/histograms', histograms);
    surface?.dataModel.set('/marks', marks);
    return { ...result, surface };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel.messages]);

  useEffect(() => {
    const { surface } = built;
    if (!surface) return;
    const subscription = surface.dataModel.subscribe<FilterModel>('/', value => {
      // Only the filters are the person's; the histograms are the app's own and are not kept.
      if (Array.isArray(value?.filters)) onChangeRef.current({ filters: structuredClone(value.filters) });
    });
    // The processor is not disposed here: React re-runs effects (always, in StrictMode) while the
    // surface built above is still the one on screen. It is released with the component.
    return () => subscription.unsubscribe();
  }, [built]);

  // A filter the person changes stops being the model's while the surface stays as it is.
  const marksKey = JSON.stringify(marks);
  useEffect(() => {
    built.surface?.dataModel.set('/marks', JSON.parse(marksKey));
  }, [built, marksKey]);

  if (!built.surface) return null;
  return (
    <div data-testid="filter-panel" className="px-3 py-2.5">
      <A2uiSurface surface={built.surface} />
    </div>
  );
}
