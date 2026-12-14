import { Catalog, type FunctionImplementation } from '@a2ui/web_core';
import type { ReactComponentImplementation } from '@a2ui/react';
import { CATALOG_OPTIONS, MITO_CATALOG_ID, MITO_FUNCTIONS } from './definition';
import { createMitoComponents, type MitoComponentsOptions } from './components';

export * from './definition';
export { catalogPrompt, type CatalogDocument } from './prompt';
export { SAMPLE_MESSAGES, SAMPLE_SURFACE_ID } from './sample';
export { createMitoComponents, type MitoComponentsOptions } from './components';

export type MitoCatalogOptions = MitoComponentsOptions & {
  /**
   * Functions to offer beside the catalog's own. Pass the basic catalog's (`BASIC_FUNCTIONS` from
   * `@a2ui/web_core/catalogs/basic/v1`) to get `required`, `regex`, `and`, `or`, `not`,
   * `formatString` and the rest, so a surface needs this catalog alone.
   */
  functions?: FunctionImplementation[];
};

/** The catalog for the A2UI React renderer: `new MessageProcessor([createMitoCatalog()])`. */
export function createMitoCatalog({ functions = [], ...options }: MitoCatalogOptions = {}) {
  return new Catalog<ReactComponentImplementation>(
    MITO_CATALOG_ID,
    '1.0',
    createMitoComponents(options),
    [...functions, ...MITO_FUNCTIONS],
    CATALOG_OPTIONS as never
  );
}
