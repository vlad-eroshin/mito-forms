import React from 'react';
import { getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';
import { Checkbox } from '../components/ui/checkbox';

// The label is rendered by the field decorator, which points at this control's id.
export const CheckBox: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  fieldIndex,
}) => {
  const inputId = getFieldId(config, fieldIndex);
  return (
    <Checkbox
      id={inputId}
      data-testid={inputId}
      name={config.name}
      checked={!!value}
      onCheckedChange={checked => onChange({ [config.name]: checked === true })}
      disabled={config.disabled}
    />
  );
};

CheckBox.displayName = 'CheckBox';
