import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MessageProcessor, STRICT_VALIDATION } from '@a2ui/web_core';
import { BASIC_FUNCTIONS } from '@a2ui/web_core/catalogs/basic/v1';
import { COMPONENT_APIS, MITO_CATALOG_ID, createMitoCatalogDefinition } from './definition';
import { SAMPLE_MESSAGES, SAMPLE_SURFACE_ID } from './sample';

const FILE = fileURLToPath(new URL('../catalog.json', import.meta.url));
const catalog = () => createMitoCatalogDefinition(BASIC_FUNCTIONS);

function run(messages: unknown[]) {
  const outbound: any[] = [];
  const processor = new MessageProcessor([catalog()] as never, undefined, {
    outboundListener: (m: unknown) => outbound.push(m),
    unifiedOutbound: true,
    // Off by default: without it a processor accepts components no catalog defines.
    validationConfig: STRICT_VALIDATION,
  } as never);
  let thrown: unknown;
  try {
    processor.processMessages(messages as never);
  } catch (e) {
    thrown = e;
  }
  return { processor, outbound, thrown };
}

describe('catalog document', () => {
  const doc = catalog().toJson() as any;

  it('describes every component, the functions and the guidance for the model', () => {
    expect(doc.catalogId).toBe(MITO_CATALOG_ID);
    expect(doc.protocolVersion).toBe('1.0');
    expect(Object.keys(doc.components)).toEqual(COMPONENT_APIS.map(api => api.name));
    for (const name of ['equals', 'isOneOf', 'includes', 'isEmpty', 'greaterThan', 'lessThan', 'required', 'not']) {
      expect(Object.keys(doc.functions)).toContain(name);
    }
    expect(doc.instructions).toContain('When');
    expect(doc.components.Select.properties.component.const).toBe('Select');
    expect(doc.components.Select.properties.options.description).toMatch(/choices/);
  });

  it('matches the catalog.json that is published (run `pnpm generate` after a change)', () => {
    const text = JSON.stringify(doc, null, 2) + '\n';
    if (process.env.UPDATE_CATALOG) writeFileSync(FILE, text);
    expect(existsSync(FILE)).toBe(true);
    expect(readFileSync(FILE, 'utf8')).toBe(text);
  });
});

describe('messages', () => {
  it('accepts the sample surface, which uses every component', () => {
    const used = new Set(
      (SAMPLE_MESSAGES[2] as any).updateComponents.components.map((c: any) => c.component)
    );
    expect([...used].sort()).toEqual(COMPONENT_APIS.map(api => api.name).sort());

    const { processor, outbound, thrown } = run(SAMPLE_MESSAGES);
    expect(thrown).toBeUndefined();
    expect(outbound.filter(m => m.error)).toEqual([]);
    const surface = processor.model.surfacesMap.get(SAMPLE_SURFACE_ID)!;
    expect(surface.dataModel.get('/filter/column')).toBe('Horsepower');
  });

  it('rejects a component the catalog does not have, and a wrongly typed property', () => {
    const head = SAMPLE_MESSAGES.slice(0, 1);
    const bad = (components: unknown[]) =>
      run([...head, { version: '1.0', updateComponents: { surfaceId: SAMPLE_SURFACE_ID, components } }]);

    const unknown = bad([{ id: 'root', component: 'Carousel' }]);
    expect(unknown.thrown ?? unknown.outbound.find(m => m.error)).toBeTruthy();

    const mistyped = bad([{ id: 'root', component: 'Slider', value: 1, min: 'low', max: 10 }]);
    expect(mistyped.thrown ?? mistyped.outbound.find(m => m.error)).toBeTruthy();
  });
});

describe('functions', () => {
  const fn = (name: string) => {
    const found = catalog().functions.get(name)!;
    return (args: Record<string, unknown>) => (found as any).execute(args, {} as never);
  };

  it('compare values for conditions', () => {
    expect(fn('equals')({ a: 'x', b: 'x' })).toBe(true);
    expect(fn('equals')({ a: 'x', b: 'y' })).toBe(false);
    expect(fn('isOneOf')({ value: 'b', options: ['a', 'b'] })).toBe(true);
    expect(fn('includes')({ list: ['a'], item: 'b' })).toBe(false);
    expect(fn('isEmpty')({ value: [] })).toBe(true);
    expect(fn('isEmpty')({ value: 0 })).toBe(false);
    expect(fn('greaterThan')({ a: 3, b: 2 })).toBe(true);
    expect(fn('lessThan')({ a: 3, b: 2 })).toBe(false);
    expect(fn('greaterThan')({ a: undefined, b: 2 })).toBe(false);
  });
});
