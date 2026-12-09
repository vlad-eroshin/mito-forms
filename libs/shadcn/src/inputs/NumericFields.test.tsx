import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NumberField } from './NumberField';
import { SliderField } from './SliderField';

describe('NumberField', () => {
  it('reports a number, not a string', () => {
    const onChange = jest.fn();
    render(
      <NumberField config={{ name: 'size', type: 'number' }} value={null} onChange={onChange} />
    );
    fireEvent.change(screen.getByTestId('number-size-0'), { target: { value: '42' } });
    expect(onChange).toHaveBeenCalledWith({ size: 42 });
  });
});

describe('SliderField', () => {
  const config = {
    name: 'opacity',
    type: 'slider' as const,
    label: 'Opacity',
    minValue: 0,
    maxValue: 1,
    step: 0.05,
    default: 1,
  };

  it('shows the value with the decimals its step needs', () => {
    render(<SliderField config={config} value={0.5} onChange={() => {}} />);
    expect(screen.getByText('0.50')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Opacity' })).toHaveAttribute('aria-valuenow', '0.5');
  });

  it('sits at the default when there is no value', () => {
    render(<SliderField config={config} value={null} onChange={() => {}} />);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '1');
  });

  it('reports a number when moved from the keyboard', () => {
    const onChange = jest.fn();
    render(<SliderField config={config} value={0.5} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith({ opacity: 0.55 });
  });
});
