import type { ColumnSchema, Row } from '../data/schema';

/**
 * Filters, as the app understands them. The agent designs the panel (which inputs, in what order,
 * with what labels) as A2UI messages, but the surface's data model has to have this shape, because
 * this is what the app turns into a test on each row.
 */
export type RangeFilter = { column: string; kind: 'range'; min: number; max: number; on?: boolean };
export type OneOfFilter = { column: string; kind: 'oneOf'; values: string[]; on?: boolean };
export type Filter = RangeFilter | OneOfFilter;
export type FilterModel = { filters: Filter[] };

/** A filter panel: the A2UI messages that draw it, and its data model as last edited. */
export type FilterPanelState = { messages: unknown[]; model: FilterModel };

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
    } else if (filter.kind === 'oneOf') {
      if (!Array.isArray(filter.values) || filter.values.some(v => typeof v !== 'string')) {
        errors.push(`${at}: values must be an array of strings (write numbers as strings).`);
      }
    } else {
      errors.push(`${at}: kind must be "range" or "oneOf".`);
    }
  });
  return errors;
}

/** The filters that are switched on and well formed. Anything else is ignored, never guessed at. */
export function activeFilters(model: FilterModel | null | undefined): Filter[] {
  return (model?.filters ?? []).filter(
    f =>
      f &&
      f.on !== false &&
      typeof f.column === 'string' &&
      ((f.kind === 'range' && typeof f.min === 'number' && typeof f.max === 'number') ||
        (f.kind === 'oneOf' && Array.isArray(f.values)))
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
    const allowed = new Set(filter.values);
    return (row: Row) => {
      const value = row[filter.column];
      return value !== null && value !== undefined && allowed.has(String(value));
    };
  });
  return row => tests.every(test => test(row));
}

export function applyFilters(rows: Row[], model: FilterModel | null | undefined): Row[] {
  const filters = activeFilters(model);
  return filters.length === 0 ? rows : rows.filter(toPredicate(filters));
}
