import { useCallback, useEffect, useState } from 'react';
import type { InputField, ParamsMap, ParamValue } from '../types';

const toNumber = (value: ParamValue | undefined): number | null => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseDraft = (text: string): number | null | undefined => {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * State for a `number` input field, shared by the adapters.
 *
 * The field reports a `number` (or `null` when emptied) through `onChange` on every keystroke that
 * forms a valid number. While the user is typing, the characters they typed are kept as a draft, so
 * an intermediate entry such as "0." or "-" is not rewritten when the value comes back from the
 * editor. The draft is dropped when the field loses focus, or when the value changes to something
 * the draft does not stand for (for example when it is replaced from outside).
 *
 * @returns props to spread on a text `<input>`, plus the current numeric value.
 */
export function useNumberInput(
  config: InputField,
  value: ParamValue | undefined,
  onChange?: (paramsMap: ParamsMap) => void
) {
  const numeric = toNumber(value);
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    setDraft(current => (current !== null && parseDraft(current) !== numeric ? null : current));
  }, [numeric]);

  const emit = useCallback(
    (next: number | null) => {
      if (onChange && next !== numeric) {
        onChange({ [config.name]: next });
      }
    },
    [config.name, numeric, onChange]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const text = e.target.value;
      setDraft(text);
      const parsed = parseDraft(text);
      if (parsed !== undefined) {
        emit(parsed);
      }
    },
    [emit]
  );

  const handleBlur = useCallback(() => {
    setDraft(null);
    if (numeric === null) {
      return;
    }
    const { minValue, maxValue } = config;
    if (typeof minValue === 'number' && numeric < minValue) {
      emit(minValue);
    } else if (typeof maxValue === 'number' && numeric > maxValue) {
      emit(maxValue);
    }
  }, [config, emit, numeric]);

  return {
    numeric,
    inputProps: {
      type: 'text' as const,
      inputMode: 'decimal' as const,
      value: draft ?? (numeric === null ? '' : String(numeric)),
      onChange: handleChange,
      onBlur: handleBlur,
    },
  };
}

/** Decimals needed to show a value that moves in increments of `step`. */
export function decimalsForStep(step: number | undefined): number {
  if (!step || Number.isInteger(step)) {
    return 0;
  }
  const text = String(step);
  const exponent = text.match(/e-(\d+)$/);
  if (exponent) {
    return Number(exponent[1]);
  }
  return text.includes('.') ? text.split('.')[1].length : 0;
}
