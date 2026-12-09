import { EditorContext, EditorContextProps, ListInputProps } from '@mito-forms/core';
import { ListEditor } from '../components/ListEditor/ListEditor';
import React, { useMemo } from 'react';
import { IntlProvider } from 'react-intl';

import { SHADCN_REGISTRY } from '../registry';

export const ListEditorWrapper: React.FunctionComponent<ListInputProps> = props => {
  const contextVal = useMemo(
    () =>
      ({
        dataSources: {},
        contextParams: {},
        componentRegistry: SHADCN_REGISTRY,
        editorMetadata: {},
        editorState: {
          formStates: {},
          editorResult: {},
        },
      }) as EditorContextProps,
    []
  );
  return (
    <IntlProvider locale="en" messages={{}}>
      <EditorContext.Provider value={contextVal}>
        <ListEditor {...props} />
      </EditorContext.Provider>
    </IntlProvider>
  );
};

ListEditorWrapper.displayName = 'ListEditorWrapper';
