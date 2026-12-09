import { FormInputFieldProps, getFieldId, useNumberInput } from '@mito-forms/core';
import React from 'react';

import 'bulma/bulma.scss';

/**
 * Numeric text input. Reports a number, or null when emptied; `minValue` and `maxValue` are
 * applied when the field loses focus.
 */
export const NumberField: React.FunctionComponent<FormInputFieldProps> = props => {
  const { config, onChange, value, fieldIndex, isValid = true } = props;
  const { inputProps } = useNumberInput(config, value, onChange);
  const inputId = getFieldId(config, fieldIndex);
  return (
    <input
      {...inputProps}
      id={inputId}
      className={`input mt-input-number-field ${!isValid ? 'is-danger' : ''}`}
      data-testid={inputId}
      aria-label={config.label}
      placeholder={config.placeHolderText}
      required={config.required}
      disabled={config.disabled}
    />
  );
};
