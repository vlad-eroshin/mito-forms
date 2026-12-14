import { MessageProcessor, STRICT_VALIDATION } from '@a2ui/web_core';
import { BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1';
import type { ReactCatalogComponent } from '@a2ui/react';
import { createMitoCatalog } from '@mito-forms/a2ui-catalog';
import { COLUMN_TYPE_ICONS } from '../controls/registry';
import type { ColumnSchema } from '../data/schema';
import { checkFilterModel, type FilterModel } from '../filters/filters';

/** One catalog for every surface: the components are stateless, the state lives in the processor. */
const catalog = createMitoCatalog({ icons: COLUMN_TYPE_ICONS, functions: BASIC_FUNCTIONS });

export const FILTER_SURFACE_ID = 'filters';

export type FilterProcessor = MessageProcessor<ReactCatalogComponent>;

/** Feed a set of messages to a fresh processor. Whatever the processor objects to comes back as text. */
export function processFilterMessages(
  messages: unknown[],
  onOutbound?: (message: unknown) => void
): { processor: FilterProcessor; errors: string[] } {
  const errors: string[] = [];
  const processor = new MessageProcessor<ReactCatalogComponent>([catalog], undefined, {
    validationConfig: STRICT_VALIDATION,
    reportErrorsOnly: true,
    ...(onOutbound ? { outboundListener: onOutbound, unifiedOutbound: true } : {}),
    errorHandler: error => errors.push(describeError(error)),
  });
  try {
    processor.processMessages(messages as never);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  return { processor, errors: Array.from(new Set(errors)) };
}

function describeError(error: unknown): string {
  const inner = (error as { error?: { message?: string; code?: string; path?: string } }).error ?? (error as never);
  const { message, code, path } = inner as { message?: string; code?: string; path?: string };
  return [code, path, message].filter(Boolean).join(': ') || JSON.stringify(error);
}

export type FilterCheck = { ok: true; model: FilterModel } | { ok: false; errors: string[] };

/**
 * Everything a filter panel has to get right before it is shown: the messages are valid A2UI for
 * the catalog, they make the one surface the app expects, its data model is a set of filters for
 * this dataset, and every filter has an input bound to it.
 */
export function checkFilterMessages(messages: unknown, schema: ColumnSchema[]): FilterCheck {
  if (!Array.isArray(messages) || messages.length === 0) {
    return { ok: false, errors: ['set_filters was called with no messages.'] };
  }
  const { processor, errors } = processFilterMessages(messages);
  try {
    if (errors.length > 0) return { ok: false, errors };
    const surface = processor.model.surfacesMap.get(FILTER_SURFACE_ID);
    if (!surface) return { ok: false, errors: [`No surface with the id "${FILTER_SURFACE_ID}" was created.`] };
    const model = structuredClone(surface.dataModel.get('/')) as FilterModel;
    const modelErrors = checkFilterModel(model, schema);
    if (modelErrors.length > 0) return { ok: false, errors: modelErrors };

    const components = JSON.stringify(
      messages.flatMap(m => (m as { updateComponents?: { components?: unknown[] } }).updateComponents?.components ?? [])
    );
    if (!components.includes('"id":"root"')) return { ok: false, errors: ['No component has the id "root".'] };
    const unbound = model.filters
      .map((_, index) => `/filters/${index}/`)
      .filter(prefix => !components.includes(`"@path":"${prefix}`));
    if (unbound.length > 0) {
      return { ok: false, errors: unbound.map(prefix => `No input is bound to a path under ${prefix}, so the person cannot adjust that filter.`) };
    }
    return { ok: true, model };
  } finally {
    processor.dispose?.();
  }
}
