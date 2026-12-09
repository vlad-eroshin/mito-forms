import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { getFieldId, useOptionIcon } from '@mito-forms/core';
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
  const iconFor = useOptionIcon();
  // When any option has an icon, the others get an empty slot so the labels stay aligned.
  const hasIcons = !!selectOptions?.some(
    (option) => typeof option !== 'string' && iconFor(option.icon)
  );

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
                {hasIcons ? (
                  <span className="flex items-center gap-2">
                    <OptionIcon icon={iconFor(option.icon)} />
                    {option.label}
                  </span>
                ) : (
                  option.label
                )}
              </SelectItem>
            );
          }
        })}
      </SelectContent>
    </Select>
  );
};

const OptionIcon: React.FunctionComponent<{
  icon: React.FunctionComponent<{ className?: string }> | undefined;
}> = ({ icon: Icon }) =>
  Icon ? (
    <Icon className="size-3.5 flex-none" />
  ) : (
    <span className="size-3.5 flex-none" aria-hidden="true" />
  );

Selector.displayName = 'Selector';
