import { detectGeo, type GeoKind } from './geo';

export type Row = Record<string, unknown>;

export type ColumnType = 'quantitative' | 'nominal' | 'ordinal' | 'temporal';

/** What the model is shown about a column. Never the rows themselves. */
export type ColumnSchema = {
  name: string;
  type: ColumnType;
  /** Number of distinct non-null values. */
  cardinality: number;
  nullCount: number;
  /** Numeric columns only. */
  min?: number;
  max?: number;
  /** Date columns only: the earliest and latest day, as YYYY-MM-DD. */
  firstDay?: string;
  lastDay?: string;
  samples: (string | number | boolean)[];
  /** Set when the values name places a map can draw. */
  geo?: GeoKind;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const NAMED_DATE = /^[A-Za-z]{3,9} \d{1,2},? \d{4}$/;
/** Integer columns with this many distinct values or fewer read as ordered categories. */
const ORDINAL_MAX_CARDINALITY = 10;
/** Share of non-null values that must agree before a column takes a type. */
const TYPE_MAJORITY = 0.9;
const SAMPLE_COUNT = 5;

const isMissing = (v: unknown) =>
  v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));

const looksLikeDate = (v: unknown) =>
  typeof v === 'string' && (ISO_DATE.test(v) || NAMED_DATE.test(v)) && !Number.isNaN(Date.parse(v));

/**
 * The calendar day of a date value, as YYYY-MM-DD. A value written ISO-style keeps the day it was
 * written with; anything else ("Jan 1 2000") is read as local time. Days compare as text.
 */
export function dayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const d = new Date(time);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function deriveSchema(rows: Row[]): ColumnSchema[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        names.push(key);
      }
    }
  }
  return names.map(name => deriveColumn(name, rows));
}

function deriveColumn(name: string, rows: Row[]): ColumnSchema {
  const distinct = new Set<unknown>();
  let nullCount = 0;
  let numbers = 0;
  let integers = 0;
  let dates = 0;
  let present = 0;
  let min = Infinity;
  let max = -Infinity;
  let firstDay = '';
  let lastDay = '';

  for (const row of rows) {
    const value = row[name];
    if (isMissing(value)) {
      nullCount++;
      continue;
    }
    present++;
    distinct.add(value);
    if (typeof value === 'number') {
      numbers++;
      if (Number.isInteger(value)) integers++;
      if (value < min) min = value;
      if (value > max) max = value;
    } else if (looksLikeDate(value)) {
      dates++;
      const day = dayOf(value);
      if (day && (!firstDay || day < firstDay)) firstDay = day;
      if (day && day > lastDay) lastDay = day;
    }
  }

  let type: ColumnType = 'nominal';
  if (present > 0 && numbers / present >= TYPE_MAJORITY) {
    type =
      integers === numbers && distinct.size <= ORDINAL_MAX_CARDINALITY ? 'ordinal' : 'quantitative';
  } else if (present > 0 && dates / present >= TYPE_MAJORITY) {
    type = 'temporal';
  }

  const samples = Array.from(distinct)
    .slice(0, SAMPLE_COUNT)
    .map(v => (typeof v === 'number' || typeof v === 'boolean' ? v : String(v)));

  const isNumeric = type === 'quantitative' || type === 'ordinal';
  const geo = type === 'nominal' ? detectGeo(distinct) : undefined;
  return {
    name,
    type,
    cardinality: distinct.size,
    nullCount,
    ...(isNumeric && numbers > 0 ? { min, max } : {}),
    ...(type === 'temporal' && firstDay ? { firstDay, lastDay } : {}),
    samples,
    ...(geo ? { geo } : {}),
  };
}
