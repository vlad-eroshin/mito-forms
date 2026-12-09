import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { decimalsForStep, useNumberInput } from './useNumberInput';
import type { InputField, ParamsMap, ParamValue } from '../types';

const field: InputField = { name: 'amount', type: 'number', minValue: 0, maxValue: 10 };

/** Mimics an editor that feeds the reported value straight back in. */
function Harness({ onReport, initial = null }: { onReport: (p: ParamsMap) => void; initial?: ParamValue }) {
  const [value, setValue] = React.useState<ParamValue>(initial);
  const { inputProps } = useNumberInput(field, value, params => {
    onReport(params);
    setValue(params.amount);
  });
  return <input aria-label="amount" {...inputProps} />;
}

describe('useNumberInput', () => {
  it('reports numbers and keeps what the user typed while typing', () => {
    const onReport = jest.fn();
    render(<Harness onReport={onReport} />);
    const input = screen.getByLabelText('amount') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '0.' } });
    expect(onReport).toHaveBeenLastCalledWith({ amount: 0 });
    // The round-trip through the editor must not rewrite "0." to "0".
    expect(input.value).toBe('0.');

    fireEvent.change(input, { target: { value: '0.5' } });
    expect(onReport).toHaveBeenLastCalledWith({ amount: 0.5 });
    expect(input.value).toBe('0.5');
  });

  it('does not report text that is not a number, and restores the value on blur', () => {
    const onReport = jest.fn();
    render(<Harness onReport={onReport} initial={3} />);
    const input = screen.getByLabelText('amount') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '3x' } });
    expect(onReport).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('3');
  });

  it('reports null when emptied', () => {
    const onReport = jest.fn();
    render(<Harness onReport={onReport} initial={3} />);
    fireEvent.change(screen.getByLabelText('amount'), { target: { value: '' } });
    expect(onReport).toHaveBeenLastCalledWith({ amount: null });
  });

  it('clamps to minValue and maxValue on blur', () => {
    const onReport = jest.fn();
    render(<Harness onReport={onReport} />);
    const input = screen.getByLabelText('amount') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '25' } });
    fireEvent.blur(input);
    expect(onReport).toHaveBeenLastCalledWith({ amount: 10 });
    expect(input.value).toBe('10');
  });
});

describe('decimalsForStep', () => {
  it('derives the decimals a step needs', () => {
    expect(decimalsForStep(undefined)).toBe(0);
    expect(decimalsForStep(10)).toBe(0);
    expect(decimalsForStep(0.05)).toBe(2);
    expect(decimalsForStep(0.5)).toBe(1);
    expect(decimalsForStep(1e-7)).toBe(7);
  });
});
