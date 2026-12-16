import type { ColumnSchema, Row } from '../data/schema';
import { geoColumns, isMap } from '../spec/map';
import { isSankey, MAX_STAGES, MIN_STAGES, stageColumns } from '../spec/sankey';
import { toRenderSpec, type Spec } from '../spec/spec';

export type ValidationResult = { ok: true; spec: Spec } | { ok: false; errors: string[] };

/** Keys the runtime owns. The model is told to leave them out; if it does not, they are dropped. */
const RUNTIME_KEYS = ['$schema', 'data', 'width', 'height', 'autosize'];
const MULTI_VIEW_KEYS = ['layer', 'facet', 'repeat', 'concat', 'hconcat', 'vconcat', 'spec'];
const MAX_SCHEMA_ERRORS = 4;

/**
 * Bring a model's spec into the shape the app stores, without changing what it means: runtime keys
 * dropped, `mark` in object form, `encoding` present. Returns null when it is not a spec at all.
 */
export function normalizeSpec(candidate: unknown): Spec | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const spec: Record<string, unknown> = { ...(candidate as Record<string, unknown>) };
  for (const key of RUNTIME_KEYS) delete spec[key];
  if (typeof spec.mark === 'string') spec.mark = { type: spec.mark };
  if (spec.encoding === undefined) spec.encoding = {};
  return spec as Spec;
}

/**
 * Everything a model's spec must pass before it replaces the chart. The checks run cheapest first
 * and stop at the first stage that fails, so the model gets one focused set of problems to repair.
 *
 *   1. shape        an object, single view, with a mark, and no filter transforms
 *   2. fields       every encoded field is a real column (or made by a transform)
 *   3. scales       no log scale over a column that holds zero or negative values
 *   4. schema       valid against the Vega-Lite JSON schema
 *   5. compile      Vega-Lite and Vega accept it
 *   6. marks        it draws at least one mark for this dataset
 */
export async function validateSpec(candidate: unknown, schema: ColumnSchema[], rows: Row[]): Promise<ValidationResult> {
  const spec = normalizeSpec(candidate);
  if (!spec) return { ok: false, errors: ['`spec` must be a JSON object.'] };

  const shape = checkShape(spec);
  if (shape.length > 0) return { ok: false, errors: shape };

  const fields = checkFields(spec, schema);
  if (fields.length > 0) return { ok: false, errors: fields };

  const map = checkMap(spec, schema);
  if (map.length > 0) return { ok: false, errors: map };

  const flow = checkSankey(spec, schema);
  if (flow.length > 0) return { ok: false, errors: flow };

  const scales = checkScales(spec, schema);
  if (scales.length > 0) return { ok: false, errors: scales };

  // A Sankey is the app's own mark, so the Vega-Lite schema has nothing to say about it. What it
  // is drawn from is Vega-Lite the app writes, and that is still compiled and run below.
  const schemaErrors = isSankey(spec) ? [] : await checkAgainstSchema(spec);
  if (schemaErrors.length > 0) return { ok: false, errors: schemaErrors };

  const renderError = await checkRenders(spec, rows);
  if (renderError) return { ok: false, errors: [renderError] };

  return { ok: true, spec };
}

function checkShape(spec: Spec): string[] {
  const errors: string[] = [];
  const multi = MULTI_VIEW_KEYS.filter(key => key in spec);
  if (multi.length > 0) {
    errors.push(`Only single-view specs are supported; remove ${multi.map(k => `\`${k}\``).join(', ')}.`);
  }
  if (!spec.mark || typeof spec.mark !== 'object' || typeof spec.mark.type !== 'string') {
    errors.push('`mark` must be an object with a `type`, for example {"type": "bar"}.');
  }
  if (typeof spec.encoding !== 'object' || spec.encoding === null || Array.isArray(spec.encoding)) {
    errors.push('`encoding` must be an object.');
  }
  if (spec.transform !== undefined && !Array.isArray(spec.transform)) {
    errors.push('`transform` must be an array.');
  }
  if (Array.isArray(spec.transform) && spec.transform.some(t => t && typeof t === 'object' && 'filter' in t)) {
    errors.push('Filter transforms are not allowed; filtering is not available yet.');
  }
  return errors;
}

/**
 * A map needs a column whose values name places, and it has no axes. Without the first there is
 * nothing to draw; with axes left in, the controls would show options the map ignores.
 */
function checkMap(spec: Spec, schema: ColumnSchema[]): string[] {
  if (!isMap(spec)) return [];
  const places = geoColumns(schema).map(column => column.name);
  if (places.length === 0) {
    return ['This dataset has no column that names places, so it cannot be drawn as a map. Use another mark.'];
  }
  const errors: string[] = [];
  const place = spec.encoding.detail?.field;
  if (!place || !places.includes(place)) {
    errors.push(
      `A geoshape map needs encoding.detail set to a place column, {"field": ..., "type": "nominal"}. ` +
        `Place columns are: ${places.map(name => JSON.stringify(name)).join(', ')}.`
    );
  }
  const color = spec.encoding.color;
  if (!color?.aggregate) {
    errors.push(
      'A geoshape map needs encoding.color to be a summarised number: {"aggregate": "count", "type": "quantitative"}, ' +
        'or a numeric field with an aggregate (mean, median, sum, min, max).'
    );
  }
  const extra = ['x', 'y', 'size', 'facet', 'longitude', 'latitude'].filter(channel => spec.encoding[channel]);
  if (extra.length > 0) errors.push(`A geoshape map takes only encoding.detail and encoding.color; remove ${extra.join(', ')}.`);
  if (Array.isArray(spec.transform) && spec.transform.length > 0) errors.push('A geoshape map takes no transforms; the app joins the rows to the outlines.');
  return errors;
}

/**
 * A Sankey is described on the mark, not by axes: two to four category columns as its stages, and
 * optionally a number to summarise for the band size. Anything else in the spec would be ignored.
 */
function checkSankey(spec: Spec, schema: ColumnSchema[]): string[] {
  if (!isSankey(spec)) return [];
  const columns = stageColumns(schema).map(column => column.name);
  if (columns.length < MIN_STAGES) {
    return ['This dataset has fewer than two category columns with a handful of values, so it cannot be drawn as a Sankey. Use another mark.'];
  }
  const errors: string[] = [];
  const stages = spec.mark.stages;
  const valid =
    Array.isArray(stages) &&
    stages.length >= MIN_STAGES &&
    stages.length <= MAX_STAGES &&
    stages.every(stage => typeof stage === 'string' && columns.includes(stage)) &&
    new Set(stages).size === stages.length;
  if (!valid) {
    errors.push(
      `A sankey mark needs mark.stages: ${MIN_STAGES} to ${MAX_STAGES} different column names, left to right, ` +
        `each one of: ${columns.map(name => JSON.stringify(name)).join(', ')}.`
    );
  }
  const size = spec.encoding.size;
  const column = schema.find(c => c.name === size?.field);
  const counted = size && !size.field && size.aggregate === 'count';
  const summed =
    size?.field && ['sum', 'mean', 'median', 'min', 'max'].includes(size.aggregate ?? '') && column?.type === 'quantitative';
  if (size && !counted && !summed) {
    errors.push(
      'On a sankey, encoding.size is the band size: {"aggregate": "count", "type": "quantitative"} for a count of rows, ' +
        'or {"field": <a numeric column>, "aggregate": "sum" | "mean" | "median" | "min" | "max", "type": "quantitative"}.'
    );
  }
  const extra = Object.keys(spec.encoding).filter(channel => channel !== 'size' && spec.encoding[channel]);
  if (extra.length > 0) errors.push(`A sankey takes only encoding.size; remove ${extra.join(', ')}.`);
  if (Array.isArray(spec.transform) && spec.transform.length > 0) errors.push('A sankey takes no transforms; the app summarises the rows itself.');
  return errors;
}

/**
 * A log scale has no place for zero or a negative number. Vega still draws the marks, piled up at
 * one edge of an axis with no ticks, so the chart passes every later check while showing nothing.
 * Counts are left alone: a group that exists has at least one row.
 */
function checkScales(spec: Spec, schema: ColumnSchema[]): string[] {
  const errors: string[] = [];
  for (const [channel, def] of Object.entries(spec.encoding)) {
    if (!def || Array.isArray(def) || def.scale?.type !== 'log' || def.aggregate === 'count') continue;
    const column = schema.find(c => c.name === def.field);
    if (column?.min === undefined || column.min > 0) continue;
    errors.push(
      `encoding.${channel} uses a log scale, but ${JSON.stringify(column.name)} goes down to ${column.min}, ` +
        `and a log scale cannot place zero or negative values. Use scale.type "sqrt", which spreads a ` +
        `long-tailed column and starts at zero, or leave the scale linear.`
    );
  }
  return errors;
}

/** Names a transform introduces through `as`, which are valid fields alongside the columns. */
function derivedFields(spec: Spec): Set<string> {
  const names = new Set<string>();
  const addNames = (value: unknown) => {
    if (typeof value === 'string') names.add(value);
    else if (Array.isArray(value)) value.forEach(addNames);
  };
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        if (key === 'as') addNames(inner);
        else walk(inner);
      }
    }
  };
  walk(spec.transform ?? []);
  return names;
}

function checkFields(spec: Spec, schema: ColumnSchema[]): string[] {
  const known = new Set(schema.map(column => column.name));
  const derived = derivedFields(spec);
  const errors: string[] = [];
  for (const [channel, def] of Object.entries(spec.encoding)) {
    const defs = Array.isArray(def) ? def : [def];
    for (const one of defs) {
      const field = one && typeof one === 'object' ? (one as { field?: unknown }).field : undefined;
      if (typeof field === 'string' && !known.has(field) && !derived.has(field)) {
        errors.push(
          `encoding.${channel}.field is ${JSON.stringify(field)}, which is not a column. ` +
            `Columns are: ${schema.map(c => JSON.stringify(c.name)).join(', ')}.`
        );
      }
    }
  }
  return errors;
}

type SchemaCheck = (spec: unknown) => string[];
let schemaCheck: Promise<SchemaCheck> | undefined;

/** The Vega-Lite schema is large, so it and the validator are loaded on the first model turn only. */
function loadSchemaCheck(): Promise<SchemaCheck> {
  schemaCheck ??= (async () => {
    const [{ default: Ajv }, { default: vegaLiteSchema }] = await Promise.all([
      import('ajv'),
      import('vega-lite/build/vega-lite-schema.json'),
    ]);
    // The schema uses formats (such as colour) and keywords ajv does not know; they are not what
    // we are checking for, so they are skipped rather than failing compilation.
    const ajv = new Ajv({ allErrors: false, strict: false, validateFormats: false, allowUnionTypes: true });
    // Validate against the single-view definition directly. The schema's root is a union of every
    // kind of spec, and errors against it mostly say the spec is not a layer, facet or repeat.
    const validate = ajv.compile({
      $ref: '#/definitions/TopLevelUnitSpec',
      definitions: (vegaLiteSchema as { definitions: object }).definitions,
    });
    return (spec: unknown) => {
      if (validate(spec)) return [];
      // Vega-Lite is still a deep union below that, so one mistake fails several branches. The
      // errors furthest into the spec are the ones about the actual mistake; report only those.
      const errors = (validate.errors ?? []).filter(e => !['anyOf', 'oneOf', 'const'].includes(e.keyword));
      const deepest = Math.max(0, ...errors.map(e => e.instancePath.split('/').length));
      const seen = new Set<string>();
      const messages: string[] = [];
      for (const error of errors.filter(e => e.instancePath.split('/').length === deepest)) {
        const where = error.instancePath ? error.instancePath.slice(1).replace(/\//g, '.') : 'spec';
        const extra =
          error.keyword === 'additionalProperties'
            ? ` (${JSON.stringify((error.params as { additionalProperty: string }).additionalProperty)})`
            : error.keyword === 'enum'
              ? `: ${JSON.stringify((error.params as { allowedValues: unknown[] }).allowedValues).slice(0, 200)}`
              : '';
        const message = `${where} ${error.message}${extra}`;
        if (!seen.has(message)) {
          seen.add(message);
          messages.push(message);
        }
        if (messages.length === MAX_SCHEMA_ERRORS) break;
      }
      return messages.length > 0 ? messages : ['The spec is not valid Vega-Lite.'];
    };
  })();
  return schemaCheck;
}

async function checkAgainstSchema(spec: Spec): Promise<string[]> {
  const check = await loadSchemaCheck();
  // `data` is required by the schema and supplied by the runtime; give it an empty stand-in.
  return check({ ...spec, data: { values: [] } });
}

type SceneNode = { marktype?: string; role?: string; items?: SceneNode[] };

/** Count drawn marks, ignoring axes, legends and titles. */
function countMarks(node: SceneNode | undefined): number {
  if (!node?.items) return 0;
  if (node.marktype && node.marktype !== 'group') return node.role === 'mark' ? node.items.length : 0;
  let total = 0;
  for (const item of node.items) for (const child of item.items ?? []) total += countMarks(child);
  return total;
}

/** Compile and run the chart off-screen. Returns a problem description, or null when it draws. */
async function checkRenders(spec: Spec, rows: Row[]): Promise<string | null> {
  const [vegaLite, vega] = await Promise.all([import('vega-lite'), import('vega')]);
  try {
    // Size does not matter off-screen; for small multiples this is the size of one panel.
    const full = toRenderSpec(spec, rows, { width: 400, height: 300 });
    const compiled = vegaLite.compile(full as never).spec;
    const view = new vega.View(vega.parse(compiled), { renderer: 'none' });
    await view.runAsync();
    const marks = countMarks((view.scenegraph() as unknown as { root: SceneNode }).root);
    view.finalize();
    if (marks === 0) {
      return 'The spec is valid but draws no marks for this dataset. Check field names, types and scale domains.';
    }
    return null;
  } catch (error) {
    return `Vega-Lite could not compile the spec: ${error instanceof Error ? error.message : String(error)}`;
  }
}
