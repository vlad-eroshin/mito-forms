import React, { useMemo } from 'react';
import {
  buildCheckedValues,
  convertInputOptions,
  generateReactKey,
  getFieldId,
} from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';

export const SwitchList: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  options,
  fieldIndex,
}) => {
  const hasOptions = !!options && options.length > 0;
  const checkedValues = useMemo(
    () => (hasOptions ? buildCheckedValues(value) : value ? [config.name] : []),
    [value, hasOptions, config.name]
  );
  // Without options the field degrades to a single boolean switch, as in the Bulma adapter.
  const convertedOptions = hasOptions
    ? convertInputOptions(options, checkedValues)
    : [{ label: config.label, value: config.name, disabled: false }];

  const handleToggle = (optValue: string, checked: boolean) => {
    if (!onChange) return;
    if (!hasOptions) {
      onChange({ [config.name]: checked });
      return;
    }
    const result = convertedOptions
      .filter(opt =>
        `${opt.value}` === optValue ? checked : checkedValues.includes(`${opt.value}`)
      )
      .map(opt => opt.value);
    onChange({ [config.name]: result });
  };

  return (
    <div className="flex flex-col gap-2" id={getFieldId(config, fieldIndex)}>
      {convertedOptions.map(opt => {
        const optId = generateReactKey(config.name, `${opt.label}`);
        const optValue = `${opt.value}`;
        return (
          <div key={`${config.name}-${optValue}`} className="flex items-center space-x-2">
            <Switch
              id={optId}
              name={optValue}
              value={optValue}
              checked={checkedValues.includes(optValue)}
              onCheckedChange={checked => handleToggle(optValue, checked)}
              disabled={config.disabled || opt.disabled}
            />
            <Label htmlFor={optId} className="text-sm font-normal leading-none">
              {opt.label}
            </Label>
          </div>
        );
      })}
    </div>
  );
};

SwitchList.displayName = 'SwitchList';
