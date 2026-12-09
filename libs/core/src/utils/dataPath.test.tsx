import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { FormEditor } from '../FormEditor';
import type { EditorMetadata, InputField } from '../types';
import { createMockComponentRegistry } from './test/mockComponentRegistry';
import {
  applyDataPathFields,
  getDataPath,
  readFieldValue,
  setDataPath,
  writeFieldValue,
} from './dataPath';

describe('getDataPath / setDataPath', () => {
  it('reads nested values and tolerates missing steps', () => {
    expect(getDataPath({ mark: { opacity: 0.5 } }, 'mark.opacity')).toBe(0.5);
    expect(getDataPath({ mark: 'bar' }, 'mark.opacity')).toBeUndefined();
    expect(getDataPath({}, 'a.b.c')).toBeUndefined();
  });

  it('creates objects along the path without mutating the source', () => {
    const source = { mark: { type: 'point' } };
    const result = setDataPath(source, 'encoding.y.scale.type', 'log');
    expect(result).toEqual({
      mark: { type: 'point' },
      encoding: { y: { scale: { type: 'log' } } },
    });
    expect(source).toEqual({ mark: { type: 'point' } });
    expect(result.mark).toBe(source.mark);
  });

  it('removes the key and any parents left empty when writing undefined', () => {
    const source = { mark: { type: 'point' }, encoding: { y: { scale: { type: 'log' } } } };
    expect(setDataPath(source, 'encoding.y.scale.type', undefined)).toEqual({
      mark: { type: 'point' },
    });
  });
});

describe('readFieldValue / writeFieldValue', () => {
  const scale: InputField = {
    name: 'yScale',
    type: 'select',
    dataPath: 'encoding.y.scale.type',
    default: 'linear',
    omitDefault: true,
  };

  it('shows the default when nothing is stored', () => {
    expect(readFieldValue(scale, {})).toBe('linear');
    expect(readFieldValue(scale, { encoding: { y: { scale: { type: 'log' } } } })).toBe('log');
  });

  it('removes the key for the default when omitDefault is set, and stores it otherwise', () => {
    const data = { encoding: { y: { scale: { type: 'log' } } } };
    expect(writeFieldValue(scale, data, 'linear')).toEqual({});
    expect(writeFieldValue({ ...scale, omitDefault: false }, data, 'linear')).toEqual({
      encoding: { y: { scale: { type: 'linear' } } },
    });
  });

  it('removes the key for an emptied field but keeps 0 and false', () => {
    const size: InputField = { name: 'size', type: 'number', dataPath: 'mark.size' };
    expect(writeFieldValue(size, { mark: { size: 30 } }, null)).toEqual({});
    expect(writeFieldValue(size, { mark: { size: 30 } }, '')).toEqual({});
    expect(writeFieldValue(size, {}, 0)).toEqual({ mark: { size: 0 } });
    expect(writeFieldValue({ ...size, type: 'switch' }, {}, false)).toEqual({
      mark: { size: false },
    });
  });
});

describe('applyDataPathFields', () => {
  it('writes only fields whose value changed, so defaults on show are not stored', () => {
    const fieldSet = {
      name: 'axes',
      fields: [
        { name: 'title', type: 'text', dataPath: 'title' },
        { name: 'yScale', type: 'select', dataPath: 'encoding.y.scale.type', default: 'linear' },
        { name: 'noPath', type: 'text' },
      ] as InputField[],
    };
    const result = applyDataPathFields(
      fieldSet,
      {},
      { title: 'Sales', yScale: 'linear', noPath: 'ignored' }
    );
    expect(result).toEqual({ title: 'Sales' });
  });
});

describe('FormEditor with dataPath fields and no reducers', () => {
  type Chart = { title?: string; mark?: { type?: string; note?: string } };
  const metadata: EditorMetadata<Chart> = {
    forms: [
      {
        id: 'chart',
        fieldSets: [
          {
            name: 'main',
            fields: [
              { name: 'title', type: 'text', label: 'Title', dataPath: 'title' },
              { name: 'note', type: 'text', label: 'Note', dataPath: 'mark.note' },
            ],
          },
        ],
      },
    ],
    reducersMap: {},
  };
  const registry = createMockComponentRegistry();

  it('reads each field from its path and writes changes back to the same place', () => {
    const handleChange = jest.fn();
    render(
      <FormEditor
        editorMetadata={metadata}
        initialData={{ title: 'Sales', mark: { type: 'bar', note: 'draft' } }}
        onChange={handleChange}
        componentRegistry={registry}
      />
    );
    expect(screen.getByDisplayValue('Sales')).toBeInTheDocument();
    expect(screen.getByDisplayValue('draft')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('draft'), { target: { value: 'final' } });
    expect(handleChange.mock.calls.at(-1)[0]).toEqual({
      title: 'Sales',
      mark: { type: 'bar', note: 'final' },
    });

    fireEvent.change(screen.getByDisplayValue('final'), { target: { value: '' } });
    expect(handleChange.mock.calls.at(-1)[0]).toEqual({ title: 'Sales', mark: { type: 'bar' } });
  });
});
