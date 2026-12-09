import React from 'react';
import { getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';
import { Switch } from '../components/ui/switch';

// The label is rendered by the field decorator, which points at this control's id.
export const SwitchField: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  fieldIndex,
}) => {
  const inputId = getFieldId(config, fieldIndex);
  return (
    <Switch
      id={inputId}
      data-testid={inputId}
      name={config.name}
      checked={!!value}
      onCheckedChange={checked => onChange({ [config.name]: checked === true })}
      disabled={config.disabled}
    />
  );
};

SwitchField.displayName = 'SwitchField';
