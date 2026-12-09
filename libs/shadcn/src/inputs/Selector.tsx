import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps, InputOption } from '@mito-forms/core';
import { cn } from '../lib/utils';

export const Selector: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  options,
  isValid = true,
  fieldIndex,
}) => {
  const inputId = getFieldId(config, fieldIndex);
  const selectOptions = options as InputOption[] | string[] | undefined;

  return (
    <Select
      value={value !== undefined && value !== null ? `${value}` : ''}
      onValueChange={(newValue) => onChange({ [config.name]: newValue })}
      disabled={config.disabled}
    >
      <SelectTrigger
        id={inputId}
        data-testid={inputId}
        className={cn('w-full', !isValid && 'border-destructive')}
      >
        <SelectValue placeholder={config.placeHolderText || 'Select an option'} />
      </SelectTrigger>
      <SelectContent>
        {selectOptions?.map((option, index) => {
          if (typeof option === 'string') {
            return (
              <SelectItem key={index} value={option}>
                {option}
              </SelectItem>
            );
          } else {
            return (
              <SelectItem
                key={index}
                value={`${option.value}`}
                disabled={option.disabled}
              >
                {option.label}
              </SelectItem>
            );
          }
        })}
      </SelectContent>
    </Select>
  );
};

Selector.displayName = 'Selector';
