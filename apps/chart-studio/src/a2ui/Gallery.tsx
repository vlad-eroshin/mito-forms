import { useEffect, useState } from 'react';
import { MessageProcessor, STRICT_VALIDATION } from '@a2ui/web_core';
import { BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1';
import { A2uiSurface, type ReactCatalogComponent } from '@a2ui/react';
import { SAMPLE_MESSAGES, SAMPLE_SURFACE_ID, createMitoCatalog } from '@mito-forms/a2ui-catalog';
import { COLUMN_TYPE_ICONS } from '../controls/registry';

/**
 * The catalog's gallery (open the app with ?a2ui). It feeds the official A2UI React renderer the
 * catalog's sample surface, which uses every component, and shows the data model and whatever the
 * renderer would send to an agent. Nothing here talks to a model.
 */
export default function Gallery() {
  const [outbound, setOutbound] = useState<unknown[]>([]);
  const [processor] = useState(() => {
    const catalog = createMitoCatalog({ icons: COLUMN_TYPE_ICONS, functions: BASIC_FUNCTIONS });
    const p = new MessageProcessor<ReactCatalogComponent>([catalog], undefined, {
      outboundListener: (message: unknown) => setOutbound(log => [...log, message]),
      unifiedOutbound: true,
      reportErrorsOnly: true,
      validationConfig: STRICT_VALIDATION,
    });
    p.processMessages(SAMPLE_MESSAGES as never);
    return p;
  });
  const [surfaces, setSurfaces] = useState(() => Array.from(processor.model.surfacesMap.values()));
  const [model, setModel] = useState<unknown>(null);

  useEffect(() => {
    const sync = () => setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const created = processor.onSurfaceCreated(sync);
    const deleted = processor.onSurfaceDeleted(sync);
    // Poll, so the page shows each edit landing in the data model as it is made.
    const timer = setInterval(() => {
      const surface = processor.model.surfacesMap.get(SAMPLE_SURFACE_ID);
      setModel(surface ? structuredClone(surface.dataModel.get('/') ?? null) : null);
    }, 250);
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
      clearInterval(timer);
    };
  }, [processor]);

  return (
    <div className="mx-auto flex max-w-[1080px] items-start gap-6 p-8">
      <div className="w-[480px] flex-none rounded-xl border border-border bg-card p-5 shadow-sm" data-testid="a2ui-surface">
        {surfaces.map(surface => (
          <A2uiSurface key={surface.id} surface={surface} />
        ))}
      </div>
      <div className="sticky top-8 min-w-0 flex-1 font-mono text-xs">
        <div className="mb-1 font-sans text-[12px] font-semibold">Data model</div>
        <pre data-testid="a2ui-model" className="max-h-[46vh] overflow-auto rounded-md bg-muted p-2">
          {JSON.stringify(model, null, 2)}
        </pre>
        <div className="mt-4 mb-1 font-sans text-[12px] font-semibold">Sent to the agent</div>
        <pre data-testid="a2ui-outbound" className="max-h-[30vh] overflow-auto rounded-md bg-muted p-2">
          {outbound.length ? JSON.stringify(outbound, null, 2) : '(nothing yet: press Apply)'}
        </pre>
      </div>
    </div>
  );
}
