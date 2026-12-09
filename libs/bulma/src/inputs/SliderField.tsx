import { decimalsForStep, FormInputFieldProps, getFieldId } from '@mito-forms/core';
import React from 'react';

import 'bulma/bulma.scss';

/**
 * Single-value slider between `minValue` (default 0) and `maxValue` (default 100), snapping to
 * `step` (default 1). Shows the current value beside the track and reports a number as it moves.
 * With no value yet, the thumb sits at the field's `default`, or at `minValue`.
 */
export const SliderField: React.FunctionComponent<FormInputFieldProps> = props => {
  const { config, onChange, value, fieldIndex } = props;
  const min = config.minValue ?? 0;
  const max = config.maxValue ?? 100;
  const step = config.step ?? 1;
  const fallback = typeof config.default === 'number' ? config.default : min;
  const parsed = value === null || value === undefined || value === '' ? NaN : Number(value);
  const current = Number.isFinite(parsed) ? parsed : fallback;
  const inputId = getFieldId(config, fieldIndex);
  return (
    <div className="is-flex is-align-items-center mt-input-slider-field">
      <input
        id={inputId}
        className="is-flex-grow-1"
        type="range"
        data-testid={inputId}
        aria-label={config.label}
        min={min}
        max={max}
        step={step}
        value={current}
        disabled={config.disabled}
        onChange={e => onChange({ [config.name]: Number(e.target.value) })}
      />
      <output htmlFor={inputId} className="ml-3">
        {current.toFixed(decimalsForStep(step))}
      </output>
    </div>
  );
};
