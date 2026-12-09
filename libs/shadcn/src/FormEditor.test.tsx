import { EditorMetadata, FormEditor } from '@mito-forms/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import '@testing-library/jest-dom';

import { editorWithConditions } from './__metadata__/editorWithConditions';
import { SHADCN_REGISTRY } from './registry';

const renderEditor = () => {
  const onChange = jest.fn();
  render(
    <FormEditor
      initialData={{}}
      editorMetadata={editorWithConditions as EditorMetadata}
      onChange={onChange}
      componentRegistry={SHADCN_REGISTRY}
    />
  );
  return onChange;
};

describe('FormEditor with the shadcn registry: conditional attributes', () => {
  it('hides a field when the switch its render condition reads is turned off', async () => {
    renderEditor();
    expect(screen.getByLabelText('Test Label')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('switch-switchInput-0'));

    await waitFor(() => expect(screen.queryByLabelText('Test Label')).not.toBeInTheDocument());
  });

  it('shows a whole fieldset once its render condition becomes true', async () => {
    renderEditor();
    const hiddenLegend = 'Fieldset Displayed when the Switch is on';
    expect(screen.queryByText(hiddenLegend)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('switch-showFieldset3-0'));

    expect(await screen.findByText(hiddenLegend)).toBeInTheDocument();
  });

  it('disables and re-enables a field from a switch list', async () => {
    renderEditor();
    // the metadata defaults the switch list to option one, which disables field one
    const fieldOne = screen.getByTestId('text-textInputD1-0');
    expect(fieldOne).toBeDisabled();
    expect(screen.getByTestId('text-textInputD4-0')).toBeEnabled();

    fireEvent.click(screen.getByLabelText('Disable Text Field One'));

    await waitFor(() => expect(screen.getByTestId('text-textInputD1-0')).toBeEnabled());
  });
});
