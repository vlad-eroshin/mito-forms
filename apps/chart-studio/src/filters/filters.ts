import { dayOf, type ColumnSchema, type Row } from '../data/schema';

/**
 * Filters, as the app understands them. The agent designs the panel (which inputs, in what order,
 * with what labels) as A2UI messages, but the surface's data model has to have this shape, because
 * this is what the app turns into a test on each row.
 */
export type RangeFilter = { column: string; kind: 'range'; min: number; max: number; on?: boolean };
export type OneOfFilter = { column: string; kind: 'oneOf'; values: string[]; on?: boolean };
/** Days as YYYY-MM-DD, both ends included. */
export type DateRangeFilter = { column: string; kind: 'dateRange'; min: string; max: string; on?: boolean };
export type Filter = RangeFilter | DateRangeFilter | OneOfFilter;
export type FilterModel = { filters: Filter[] };

/** A filter panel: the A2UI messages that draw it, and its data model as last edited. */
export type FilterPanelState = {
  messages: unknown[];
  model: FilterModel;
  /** Who last set each filter, by position. A panel saved before this was kept is all the model's. */
  origins?: ('model' | 'user')[];
};

/** Columns with this many distinct values or fewer have every value listed for the model. */
export const MAX_LISTED_VALUES = 24;

const isNumeric = (column: ColumnSchema) => column.type === 'quantitative' || column.type === 'ordinal';

/** Every value of each low-cardinality category column, so the model can offer them as choices. */
export function listCategories(schema: ColumnSchema[], rows: Row[]): Record<string, string[]> {
  const listed: Record<string, string[]> = {};
  for (const column of schema) {
    if (column.type === 'temporal' || column.type === 'quantitative') continue;
    if (column.cardinality > MAX_LISTED_VALUES) continue;
    const values = new Set<string>();
    for (const row of rows) {
      const value = row[column.name];
      if (value !== null && value !== undefined && value !== '') values.add(String(value));
    }
    listed[column.name] = Array.from(values).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  return listed;
}

/** What is wrong with a data model as a set of filters for this dataset. Empty when nothing is. */
export function checkFilterModel(model: unknown, schema: ColumnSchema[]): string[] {
  const filters = (model as FilterModel | null)?.filters;
  if (!Array.isArray(filters)) return ['The data model has no "filters" array at /filters.'];
  if (filters.length === 0) return ['The "filters" array is empty.'];
  const errors: string[] = [];
  filters.forEach((filter, index) => {
    const at = `/filters/${index}`;
    const column = schema.find(c => c.name === filter?.column);
    if (!column) {
      errors.push(`${at}: "${String(filter?.column)}" is not a column of this dataset.`);
      return;
    }
    if (filter.on !== undefined && typeof filter.on !== 'boolean') errors.push(`${at}/on must be true or false.`);
    if (filter.kind === 'range') {
      if (!isNumeric(column)) errors.push(`${at}: a range filter needs a numeric column, and "${column.name}" is ${column.type}.`);
      if (typeof filter.min !== 'number' || typeof filter.max !== 'number') errors.push(`${at}: min and max must both be numbers.`);
      else if (filter.min > filter.max) errors.push(`${at}: min is greater than max.`);
    } else if (filter.kind === 'dateRange') {
      const day = /^\d{4}-\d{2}-\d{2}$/;
      if (column.type !== 'temporal') errors.push(`${at}: a dateRange filter needs a date column, and "${column.name}" is ${column.type}.`);
      if (typeof filter.min !== 'string' || typeof filter.max !== 'string' || !day.test(filter.min) || !day.test(filter.max)) {
        errors.push(`${at}: min and max must both be days written "YYYY-MM-DD".`);
      } else if (filter.min > filter.max) errors.push(`${at}: min is after max.`);
    } else if (filter.kind === 'oneOf') {
      if (!Array.isArray(filter.values) || filter.values.some(v => typeof v !== 'string')) {
        errors.push(`${at}: values must be an array of strings (write numbers as strings).`);
      }
    } else {
      errors.push(`${at}: kind must be "range", "dateRange" or "oneOf".`);
    }
  });
  return errors;
}

/** What the app knows about the columns, used to tell a filter that is wide open from one that narrows. */
export type ColumnFacts = { schema: ColumnSchema[]; categories: Record<string, string[]> };

/**
 * A filter that keeps everything its column has: the full range, or every listed value. It is
 * treated as off, so opening a panel never drops the rows whose value is missing.
 */
function isWideOpen(filter: Filter, facts: ColumnFacts): boolean {
  if (filter.kind === 'range') {
    const column = facts.schema.find(c => c.name === filter.column);
    return column?.min !== undefined && column.max !== undefined && filter.min <= column.min && filter.max >= column.max;
  }
  if (filter.kind === 'dateRange') {
    const column = facts.schema.find(c => c.name === filter.column);
    return !!column?.firstDay && !!column.lastDay && filter.min <= column.firstDay && filter.max >= column.lastDay;
  }
  const all = facts.categories[filter.column];
  return all !== undefined && all.every(value => filter.values.includes(value));
}

/** The same filters, each set to keep everything its column has. */
export function openUp(model: FilterModel, facts: ColumnFacts): FilterModel {
  return {
    filters: model.filters.map(filter => {
      if (filter.kind === 'range') {
        const column = facts.schema.find(c => c.name === filter.column);
        return { ...filter, on: true, min: column?.min ?? filter.min, max: column?.max ?? filter.max };
      }
      if (filter.kind === 'dateRange') {
        const column = facts.schema.find(c => c.name === filter.column);
        return { ...filter, on: true, min: column?.firstDay ?? filter.min, max: column?.lastDay ?? filter.max };
      }
      return { ...filter, on: true, values: facts.categories[filter.column] ?? filter.values };
    }),
  };
}

/** The filters that narrow the rows: switched on, well formed and not wide open. Anything else is ignored. */
export function activeFilters(model: FilterModel | null | undefined, facts: ColumnFacts): Filter[] {
  return (model?.filters ?? []).filter(
    f =>
      f &&
      f.on !== false &&
      typeof f.column === 'string' &&
      ((f.kind === 'range' && typeof f.min === 'number' && typeof f.max === 'number') ||
        (f.kind === 'dateRange' && typeof f.min === 'string' && typeof f.max === 'string') ||
        (f.kind === 'oneOf' && Array.isArray(f.values))) &&
      !isWideOpen(f, facts)
  );
}

/** One test per filter; a row is kept when it passes all of them. A missing value fails a filter. */
export function toPredicate(filters: Filter[]): (row: Row) => boolean {
  const tests = filters.map(filter => {
    if (filter.kind === 'range') {
      const { column, min, max } = filter;
      return (row: Row) => {
        const value = row[column];
        return typeof value === 'number' && value >= min && value <= max;
      };
    }
    if (filter.kind === 'dateRange') {
      const { column, min, max } = filter;
      return (row: Row) => {
        const day = dayOf(row[column]);
        return day !== null && day >= min && day <= max;
      };
    }
    const allowed = new Set(filter.values);
    return (row: Row) => {
      const value = row[filter.column];
      return value !== null && value !== undefined && allowed.has(String(value));
    };
  });
  return row => tests.every(test => test(row));
}

export function applyFilters(rows: Row[], model: FilterModel | null | undefined, facts: ColumnFacts): Row[] {
  const filters = activeFilters(model, facts);
  return filters.length === 0 ? rows : rows.filter(toPredicate(filters));
}

/** Bars per histogram. Narrow enough to read in a 200 pixel strip, fine enough to show the shape. */
export const HISTOGRAM_BINS = 24;

/**
 * Row counts in equal-width bins across each range filter's column, one entry per filter (null for
 * a filter that is not a range). The panel's range inputs draw these; they are counted over every
 * row, so the bars show the whole column and the highlight shows what the filter keeps.
 */
export function filterHistograms(model: FilterModel, schema: ColumnSchema[], rows: Row[]): (number[] | null)[] {
  return model.filters.map(filter => {
    const column = schema.find(c => c.name === filter.column);
    // Dates are counted as days on a number line, the same line the date range input draws.
    const dated = filter.kind === 'dateRange';
    const min = dated ? dayNumber(column?.firstDay) : filter.kind === 'range' ? column?.min : undefined;
    const max = dated ? dayNumber(column?.lastDay) : filter.kind === 'range' ? column?.max : undefined;
    if (min === undefined || max === undefined) return null;
    const span = max - min || 1;
    const counts = new Array<number>(HISTOGRAM_BINS).fill(0);
    for (const row of rows) {
      const raw = row[filter.column];
      const value = dated ? dayNumber(dayOf(raw)) : raw;
      if (typeof value !== 'number' || Number.isNaN(value)) continue;
      counts[Math.min(HISTOGRAM_BINS - 1, Math.floor(((value - min) / span) * HISTOGRAM_BINS))]++;
    }
    return counts;
  });
}

function dayNumber(day: string | null | undefined): number | undefined {
  const m = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 : undefined;
}
