import { EditorContext, EditorContextProps, FieldSetMetadata } from '@mito-forms/core';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import '@testing-library/jest-dom';

import { SHADCN_REGISTRY } from '../../registry';
import { ListEditor } from './ListEditor';

const rowFieldset: FieldSetMetadata = {
  name: 'columns',
  fields: [
    { name: 'field', type: 'text', label: 'Field Label' },
    { name: 'note', type: 'staticText', label: 'Note' },
  ],
};

const data = [
  { field: 'Speed', note: 'first' },
  { field: 'Date', note: 'second' },
  { field: 'Color', note: 'third' },
];

const contextValue = {
  dataSources: {},
  contextParams: {},
  componentRegistry: SHADCN_REGISTRY,
  editorMetadata: {},
  editorState: { formStates: {}, editorResult: {} },
} as EditorContextProps;

const renderList = (props: Partial<React.ComponentProps<typeof ListEditor>> = {}) => {
  const onChange = jest.fn();
  render(
    <EditorContext.Provider value={contextValue}>
      <ListEditor
        name="list"
        rowFieldset={rowFieldset}
        data={data}
        onChange={onChange}
        showHeader
        {...props}
      />
    </EditorContext.Provider>
  );
  return onChange;
};

const rowValues = () =>
  screen.getAllByRole('textbox').map(input => (input as HTMLInputElement).value);

describe('shadcn ListEditor', () => {
  it('renders one table row per record under a header row', () => {
    renderList();
    expect(screen.getByRole('columnheader', { name: 'Field Label' })).toBeInTheDocument();
    expect(rowValues()).toEqual(['Speed', 'Date', 'Color']);
    expect(screen.getByText('second')).toBeInTheDocument();
    // header + three records, all real <tr> elements inside the table
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('deletes a row and reports the remaining records', () => {
    const onChange = renderList({ canDeleteRows: true });

    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[1]);

    expect(rowValues()).toEqual(['Speed', 'Color']);
    expect(onChange).toHaveBeenLastCalledWith(
      [
        { field: 'Speed', note: 'first' },
        { field: 'Color', note: 'third' },
      ],
      true
    );
  });

  it('reports the list as invalid when a delete drops below minItemsRequired', () => {
    const onChange = renderList({ canDeleteRows: true, minItemsRequired: 3 });

    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0]);

    expect(onChange).toHaveBeenLastCalledWith(expect.any(Array), false);
  });

  it('appends an empty row from the add button', () => {
    renderList({ canAddRows: true });

    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(rowValues()).toEqual(['Speed', 'Date', 'Color', '']);
  });

  it('has no add or delete controls unless asked for', () => {
    renderList();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add/i })).not.toBeInTheDocument();
  });
});
