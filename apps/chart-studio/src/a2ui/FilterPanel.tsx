import { useEffect, useMemo, useRef } from 'react';
import { A2uiSurface } from '@a2ui/react';
import type { FilterModel, FilterPanelState } from '../filters/filters';
import { FILTER_SURFACE_ID, processFilterMessages } from './filterSurface';

/**
 * The agent's filter panel: its A2UI messages, drawn by the official renderer with the mito-forms
 * catalog. The person's edits land in the surface's data model and are handed up as they happen;
 * nothing goes back to the agent.
 */
export default function FilterPanel({
  panel,
  onChange,
}: {
  panel: FilterPanelState;
  onChange: (model: FilterModel) => void;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // The messages are the identity of a panel; edits change `panel.model` and must not rebuild it.
  const start = useRef(panel.model);
  const built = useMemo(() => {
    const result = processFilterMessages(panel.messages);
    const surface = result.processor.model.surfacesMap.get(FILTER_SURFACE_ID);
    // A panel restored after a reload opens on the values it was left with, not the agent's.
    surface?.dataModel.set('/', structuredClone(start.current));
    return { ...result, surface };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel.messages]);

  useEffect(() => {
    const { surface } = built;
    if (!surface) return;
    const subscription = surface.dataModel.subscribe<FilterModel>('/', value => {
      if (value) onChangeRef.current(structuredClone(value));
    });
    // The processor is not disposed here: React re-runs effects (always, in StrictMode) while the
    // surface built above is still the one on screen. It is released with the component.
    return () => subscription.unsubscribe();
  }, [built]);

  if (!built.surface) return null;
  return (
    <div data-testid="filter-panel" className="px-4 py-3">
      <A2uiSurface surface={built.surface} />
    </div>
  );
}
