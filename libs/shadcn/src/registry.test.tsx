import React from 'react';

import { createShadcnComponentRegistry, SHADCN_REGISTRY } from './registry';
import { FieldDecorator, HorizontalFieldDecorator } from './decorators/FieldDecorator';
import { FieldsetDecorator, MultiColumnFieldsetDecorator } from './decorators/FieldsetDecorator';
import { TableRowFieldsetDecorator } from './decorators/TableRowFieldsetDecorator';
import { ListEditor } from './components/ListEditor';
import { TestInputFieldsConfigsMap } from './__metadata__/mockGenericFields';

describe('shadcn component registry', () => {
  it('provides a component for every input field type core knows about', () => {
    const registry = createShadcnComponentRegistry();
    Object.keys(TestInputFieldsConfigsMap).forEach(type => {
      expect(typeof registry.inputFields[type]).toBe('function');
    });
  });

  it('provides every utility component', () => {
    const { utilityComponents } = createShadcnComponentRegistry();
    ['addRowButton', 'deleteRowButton', 'loading', 'block', 'tabbedSection', 'divider'].forEach(
      name => expect(typeof utilityComponents[name]).toBe('function')
    );
  });

  it('resolves the decorators core asks for by name', () => {
    const registry = createShadcnComponentRegistry();
    expect(registry.getFieldDecorator('compactField')).toBe(FieldDecorator);
    expect(registry.getFieldDecorator('horizontalField')).toBe(HorizontalFieldDecorator);
    expect(registry.getFieldsetDecorator('multiColumnFieldset')).toBe(MultiColumnFieldsetDecorator);
    expect(registry.getFieldsetDecorator('tableRowFieldset')).toBe(TableRowFieldsetDecorator);
  });

  it('falls back to the defaults for unknown decorator names', () => {
    const registry = createShadcnComponentRegistry();
    expect(registry.getFieldDecorator('nope')).toBe(FieldDecorator);
    expect(registry.getFieldsetDecorator('nope')).toBe(FieldsetDecorator);
    expect(registry.getListEditorDecorator('nope')).toBe(ListEditor);
    expect(registry.getFormDecorator('nope')).toBeUndefined();
  });

  it('applies overrides without touching the shared registry', () => {
    const CustomText = () => <input data-testid="custom" />;
    const CustomFieldset = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
    const registry = createShadcnComponentRegistry({
      inputFields: { text: CustomText },
      decorators: { customDecorators: { fancyFieldset: CustomFieldset } },
    });

    expect(registry.inputFields.text).toBe(CustomText);
    expect(registry.inputFields.select).toBe(SHADCN_REGISTRY.inputFields.select);
    expect(registry.getFieldsetDecorator('fancyFieldset')).toBe(CustomFieldset);
    // built-in custom decorators survive a partial override
    expect(registry.getFieldsetDecorator('tableRowFieldset')).toBe(TableRowFieldsetDecorator);

    expect(SHADCN_REGISTRY.inputFields.text).not.toBe(CustomText);
    expect(SHADCN_REGISTRY.getFieldsetDecorator('fancyFieldset')).toBe(FieldsetDecorator);
  });

  it('carries the icons an app registers, and none by default', () => {
    const Hash = () => <svg data-testid="hash" />;
    const registry = createShadcnComponentRegistry({ icons: { number: Hash } });

    expect(registry.icons?.number).toBe(Hash);
    expect(SHADCN_REGISTRY.icons).toEqual({});
  });
});
