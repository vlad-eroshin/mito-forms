import React from 'react';
import { Input } from '../components/ui/input';
import { getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';

export const PasswordField: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  fieldIndex,
  isValid = true,
}) => {
  return (
    <Input
      type="password"
      id={getFieldId(config, fieldIndex)}
      data-testid={getFieldId(config, fieldIndex)}
      value={(value as string) || ''}
      onChange={(e) => onChange({ [config.name]: e.target.value })}
      placeholder={config.placeHolderText}
      disabled={config.disabled}
      className={!isValid ? 'border-destructive' : ''}
    />
  );
};

PasswordField.displayName = 'PasswordField';
