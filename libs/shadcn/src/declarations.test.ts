import { validateDeclaration } from '@mito-forms/core';

import { basicEditor } from './__metadata__/basic';
import { chartEditorMetadata } from './__metadata__/chartEditor';
import { editorWithCollapsibleFieldsets } from './__metadata__/collapsibleFieldsets';
import { dataSourceUsage } from './__metadata__/dataSourceUsage';
import { editorWithConditions } from './__metadata__/editorWithConditions';
import { editorWithJsonPath } from './__metadata__/jsonPathRetrieval';
import { multiColumnFieldset } from './__metadata__/multiColumnFieldset';
import { staticTextEditor } from './__metadata__/staticText';
import { tabbedLayout } from './__metadata__/tabbedLayout';
import { withListEditor } from './__metadata__/withListEditor';
import { SHADCN_REGISTRY } from './registry';

const EXAMPLES: [string, object][] = [
  ['basic', basicEditor],
  ['chartEditor', chartEditorMetadata],
  ['collapsibleFieldsets', editorWithCollapsibleFieldsets],
  ['dataSourceUsage', dataSourceUsage],
  ['editorWithConditions', editorWithConditions],
  ['jsonPathRetrieval', editorWithJsonPath],
  ['multiColumnFieldset', multiColumnFieldset],
  ['staticText', staticTextEditor],
  ['tabbedLayout', tabbedLayout],
  ['withListEditor', withListEditor],
];

describe('example declarations as wire format', () => {
  // What travels between an agent and the client is JSON. Reducers are functions
  // and are not part of it, so they are left out here; staticText and
  // withListEditor rely on them to shape their result and fall back to the
  // default nested result without them.
  it.each(EXAMPLES)('%s validates against the schema and the shadcn registry', (_name, example) => {
    const wire = JSON.stringify({ ...example, reducersMap: undefined });
    const result = validateDeclaration(wire, { componentRegistry: SHADCN_REGISTRY });
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });
});
