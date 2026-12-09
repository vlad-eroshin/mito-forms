import React from 'react';
import { Input } from '../components/ui/input';
import { getFieldId, useNumberInput } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';

/**
 * Numeric text input. Reports a number, or null when emptied; `minValue` and `maxValue` are
 * applied when the field loses focus.
 */
export const NumberField: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  fieldIndex,
  isValid = true,
}) => {
  const { inputProps } = useNumberInput(config, value, onChange);
  const inputId = getFieldId(config, fieldIndex);
  return (
    <Input
      {...inputProps}
      id={inputId}
      data-testid={inputId}
      placeholder={config.placeHolderText}
      disabled={config.disabled}
      className={!isValid ? 'border-destructive' : ''}
    />
  );
};

NumberField.displayName = 'NumberField';
