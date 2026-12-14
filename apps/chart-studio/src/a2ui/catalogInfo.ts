import type { RendererCatalog } from '../agent/protocol';

let cached: Promise<RendererCatalog> | undefined;

/**
 * What this browser tells the agent it can render: the catalog's id and its reference text. Built
 * from catalog.json alone, so asking for it does not load the A2UI renderer.
 */
export function rendererCatalog(): Promise<RendererCatalog> {
  cached ??= Promise.all([
    import('../../../../libs/a2ui-catalog/catalog.json'),
    import('../../../../libs/a2ui-catalog/src/prompt'),
  ]).then(([document, { catalogPrompt }]) => {
    const doc = (document.default ?? document) as unknown as Parameters<typeof catalogPrompt>[0];
    return { catalogId: doc.catalogId, prompt: catalogPrompt(doc) };
  });
  return cached;
}
