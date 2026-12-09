import React, { useMemo } from 'react';
import {
  buildCheckedValues,
  convertInputOptions,
  generateReactKey,
  getFieldId,
} from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';
import { Checkbox } from '../components/ui/checkbox';
import { Label } from '../components/ui/label';

export const CheckList: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  options,
  fieldIndex,
}) => {
  const checkedValues = useMemo(() => buildCheckedValues(value), [value]);
  const convertedOptions = options ? convertInputOptions(options, checkedValues) : [];

  const handleToggle = (optValue: string, checked: boolean) => {
    if (!onChange) return;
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
        const optId = generateReactKey(config.name, opt.label);
        const optValue = `${opt.value}`;
        return (
          <div key={optId} className="flex items-center space-x-2">
            <Checkbox
              id={optId}
              name={config.name}
              value={optValue}
              checked={checkedValues.includes(optValue)}
              onCheckedChange={checked => handleToggle(optValue, checked === true)}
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

CheckList.displayName = 'CheckList';
