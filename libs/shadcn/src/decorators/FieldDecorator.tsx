import React from 'react';
import type { InputFieldLayoutProps } from '@mito-forms/core';
import { Label } from '../components/ui/label';
import { cn } from '../lib/utils';

const FieldMessages: React.FunctionComponent<
  Pick<InputFieldLayoutProps, 'helpText' | 'validationErrors'>
> = ({ helpText, validationErrors }) => (
  <>
    {helpText && <p className="text-sm text-muted-foreground">{helpText}</p>}
    {validationErrors &&
      validationErrors.map(error => (
        <p key={error} className="text-sm text-destructive">
          {error}
        </p>
      ))}
  </>
);

const FieldLabel: React.FunctionComponent<Pick<InputFieldLayoutProps, 'id' | 'label' | 'required'>> = ({
  id,
  label,
  required,
}) => (
  <Label htmlFor={id} className="text-sm font-medium leading-none">
    {label}
    {required && (
      <span className="text-destructive" aria-hidden="true">
        *
      </span>
    )}
  </Label>
);

export const FieldDecorator: React.FunctionComponent<InputFieldLayoutProps> = ({
  id,
  label,
  controlElement,
  required,
  isValid = true,
  helpText,
  validationErrors,
}) => {
  return (
    <div className={cn('space-y-2', required && 'mf-required-field')}>
      {label && <FieldLabel id={id} label={label} required={required} />}
      <div className={cn(!isValid && 'mf-invalid-field')}>{controlElement}</div>
      <FieldMessages helpText={helpText} validationErrors={validationErrors} />
    </div>
  );
};

FieldDecorator.displayName = 'FieldDecorator';

export const HorizontalFieldDecorator: React.FunctionComponent<InputFieldLayoutProps> = ({
  id,
  label,
  controlElement,
  required,
  isValid = true,
  helpText,
  validationErrors,
}) => {
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-4',
        required && 'mf-required-field'
      )}
    >
      <div className="pt-2.5">
        {label && <FieldLabel id={id} label={label} required={required} />}
      </div>
      <div className={cn('space-y-2', !isValid && 'mf-invalid-field')}>
        {controlElement}
        <FieldMessages helpText={helpText} validationErrors={validationErrors} />
      </div>
    </div>
  );
};

HorizontalFieldDecorator.displayName = 'HorizontalFieldDecorator';
