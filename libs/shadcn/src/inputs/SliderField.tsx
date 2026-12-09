import React from 'react';
import { Slider } from '../components/ui/slider';
import { decimalsForStep, getFieldId } from '@mito-forms/core';
import type { FormInputFieldProps } from '@mito-forms/core';

/**
 * Single-value slider between `minValue` (default 0) and `maxValue` (default 100), snapping to
 * `step` (default 1). Shows the current value beside the track and reports a number as it moves.
 * With no value yet, the thumb sits at the field's `default`, or at `minValue`.
 */
export const SliderField: React.FunctionComponent<FormInputFieldProps> = ({
  config,
  value,
  onChange,
  fieldIndex,
}) => {
  const min = config.minValue ?? 0;
  const max = config.maxValue ?? 100;
  const step = config.step ?? 1;
  const fallback = typeof config.default === 'number' ? config.default : min;
  const parsed = value === null || value === undefined || value === '' ? NaN : Number(value);
  const current = Number.isFinite(parsed) ? parsed : fallback;
  const inputId = getFieldId(config, fieldIndex);

  return (
    <div className="flex items-center gap-3">
      <Slider
        thumbId={inputId}
        thumbLabel={config.label}
        data-testid={inputId}
        min={min}
        max={max}
        step={step}
        value={[current]}
        disabled={config.disabled}
        onValueChange={([next]) => onChange({ [config.name]: next })}
      />
      <output htmlFor={inputId} className="min-w-8 text-right text-sm tabular-nums">
        {current.toFixed(decimalsForStep(step))}
      </output>
    </div>
  );
};

SliderField.displayName = 'SliderField';
