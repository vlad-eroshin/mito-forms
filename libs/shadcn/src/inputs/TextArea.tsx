import React from 'react';
import { Textarea } from '../components/ui/textarea';
import { getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';

export const TextArea: React.FunctionComponent<FormInputFieldProps> = ({
                                                                         config,
                                                                         value,
                                                                         onChange,
  fieldIndex,
                                                                         isValid = true
                                                                       }) => {
  return (
    <Textarea
      id={getFieldId(config, fieldIndex)}
      data-testid={getFieldId(config, fieldIndex)}
      value={(value as string) || ''}
      onChange={(e) => onChange({ [config.name]: e.target.value })}
      placeholder={config.placeHolderText}
      disabled={config.disabled}
      className={!isValid ? 'border-destructive' : ''}
      rows={config.customProps?.rows as number || 10}
    />
  );
};

TextArea.displayName = 'TextArea';
