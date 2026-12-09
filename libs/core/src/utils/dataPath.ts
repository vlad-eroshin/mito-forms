import type {
  FieldSetEntry,
  FieldSetMetadata,
  InputField,
  ParamsMap,
  ParamValue,
} from '../types';

const isMissing = (value: unknown) => value === null || value === undefined;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Read a dotted path such as `mark.opacity` from an object.
 * Returns undefined when any step along the way is missing. Keys containing a dot are not supported.
 */
export function getDataPath(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Write a dotted path without mutating `source`; objects along the path are copied or created.
 * Writing `undefined` removes the key, and any parent object left empty by the removal is removed
 * too, so the edited object never accumulates `{}` leftovers.
 */
export function setDataPath<T>(source: T, path: string, value: unknown): T {
  return writeAt(source, path.split('.'), value) as T;
}

function writeAt(node: unknown, keys: string[], value: unknown): unknown {
  const [key, ...rest] = keys;
  const base: Record<string, unknown> = isPlainObject(node) ? { ...node } : {};
  const next = rest.length === 0 ? value : writeAt(base[key], rest, value);
  const emptied = rest.length > 0 && isPlainObject(next) && Object.keys(next).length === 0;
  if (next === undefined || emptied) {
    delete base[key];
  } else {
    base[key] = next;
  }
  return base;
}

const sameValue = (a: unknown, b: unknown): boolean =>
  a === b ||
  (isMissing(a) && isMissing(b)) ||
  (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

/**
 * Value a field with a `dataPath` shows for the given edited object: what is stored at the path,
 * or the field's `default` when nothing is stored there.
 */
export function readFieldValue(field: InputField, data: unknown): ParamValue | undefined {
  const stored = getDataPath(data, field.dataPath as string) as ParamValue | undefined;
  return isMissing(stored) ? field.default : stored;
}

/**
 * Store a field's value at its `dataPath` and return the updated object.
 *
 * The key is removed, rather than stored, when the value is empty (null, undefined or '') or, with
 * `omitDefault`, when it equals the field's `default`.
 */
export function writeFieldValue<T>(field: InputField, data: T, value: ParamValue | undefined): T {
  const empty = isMissing(value) || value === '';
  const isDefault = !!field.omitDefault && sameValue(value, field.default);
  return setDataPath(data, field.dataPath as string, empty || isDefault ? undefined : value);
}

/** Fields of a plain fieldset that declare where their value lives. Rows of a list do not qualify. */
export function getDataPathFields(fieldSet: FieldSetEntry | undefined): InputField[] {
  if (!fieldSet || fieldSet.type === 'fieldSetList') {
    return [];
  }
  return ((fieldSet as FieldSetMetadata).fields as InputField[]).filter(
    field => field.type !== 'divider' && !!field.dataPath
  );
}

/**
 * Apply a fieldset's submitted values to the edited object for every field that has a `dataPath`.
 * Only fields whose value actually changed are written, so a field merely showing its default does
 * not get that default stored as a side effect of editing its neighbour.
 */
export function applyDataPathFields<T>(fieldSet: FieldSetEntry, data: T, values: ParamsMap): T {
  return getDataPathFields(fieldSet).reduce((next, field) => {
    const value = values?.[field.name];
    if (value === undefined || sameValue(value, readFieldValue(field, data))) {
      return next;
    }
    return writeFieldValue(field, next, value);
  }, data);
}
