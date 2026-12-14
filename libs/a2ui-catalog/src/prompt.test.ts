import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogPrompt } from './prompt';
import { COMPONENT_APIS } from './definition';

const doc = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));

describe('catalogPrompt', () => {
  const text = catalogPrompt(doc);

  it('names every component and function, with the instructions', () => {
    for (const api of COMPONENT_APIS) expect(text).toContain(`### ${api.name}`);
    expect(text).toContain('- equals(a, b) -> boolean');
    expect(text).toContain('- required(');
    expect(text).toContain('Showing a field only when it applies');
  });

  it('writes properties compactly: type, whether required, description', () => {
    expect(text).toContain('- min (required): number.');
    expect(text).toContain('- value (required): number | binding | call.');
    expect(text).toContain('- options (required): {label: string, value: string, icon?: string, disabled?: boolean}[].');
    expect(text).toContain('- rows (required): id[] | {componentId: id, path: string}. A template');
    expect(text).not.toContain('Represents a string');
  });

  it('is a fraction of the size of the document', () => {
    expect(text.length).toBeLessThan(JSON.stringify(doc).length / 3);
  });
});
