/**
 * A small JSON Schema evaluator covering only the keywords the declaration
 * schema uses, so core does not need a schema-validation dependency.
 * The tests run the same fixtures through Ajv to confirm both agree.
 *
 * Supported: type, enum, const, required, properties, additionalProperties: false,
 * items, minItems, maxProperties, minLength, minimum, pattern, anyOf, local $ref.
 */
export type SchemaNode = { readonly [keyword: string]: unknown };

export type SchemaIssue = {
  /** JSON Pointer to the offending value, '' for the root. */
  path: string;
  keyword: string;
  message: string;
};

const typeOf = (value: unknown): string => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
};

const matchesType = (value: unknown, expected: string): boolean => {
  const actual = typeOf(value);
  return actual === expected || (expected === 'number' && actual === 'integer');
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeOf(value) === 'object';

const escapePointer = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

const describeValue = (value: unknown): string => {
  const text = typeof value === 'function' ? 'a function' : JSON.stringify(value);
  return text && text.length > 60 ? `${text.slice(0, 57)}...` : `${text}`;
};

const resolveRef = (root: SchemaNode, ref: string): SchemaNode => {
  if (!ref.startsWith('#/')) {
    throw new Error(`Unsupported $ref '${ref}': only local references are supported`);
  }
  let node: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    node = (node as Record<string, unknown>)?.[part];
  }
  if (!node) {
    throw new Error(`Unresolved $ref '${ref}'`);
  }
  return node as SchemaNode;
};

/** Follows $ref chains to the schema that actually carries the keywords. */
const deref = (root: SchemaNode, schema: SchemaNode): SchemaNode => {
  let node = schema;
  while (typeof node.$ref === 'string') {
    node = resolveRef(root, node.$ref);
  }
  return node;
};

/**
 * When no anyOf branch matches, reporting every branch's errors is noise.
 * Pick the branch the author most plausibly meant: one whose discriminating
 * `type` property accepts the value's `type`, otherwise the one with fewest errors.
 */
const closestBranch = (
  root: SchemaNode,
  branches: SchemaNode[],
  value: unknown,
  results: SchemaIssue[][],
  path: string
): number => {
  if (isPlainObject(value)) {
    const candidates = branches
      .map((branch, index) => ({ branch: deref(root, branch), index }))
      .filter(({ branch }) => {
        const typeSchema = (branch.properties as Record<string, SchemaNode>)?.type;
        if (!typeSchema) return false;
        if (!('type' in value)) {
          return !((branch.required as string[]) || []).includes('type');
        }
        return evaluate(root, typeSchema, value.type, '').length === 0;
      });
    if (candidates.length === 1) {
      return candidates[0].index;
    }
  }
  // Prefer a branch that at least has the right JSON type, then fewest errors.
  const score = (index: number) =>
    (results[index].some(issue => issue.keyword === 'type' && issue.path === path) ? 1000 : 0) +
    results[index].length;
  return results.map((_, index) => index).sort((a, b) => score(a) - score(b))[0];
};

function evaluate(
  root: SchemaNode,
  schema: SchemaNode,
  value: unknown,
  path: string
): SchemaIssue[] {
  if (typeof schema.$ref === 'string') {
    // draft-07: siblings of $ref are ignored
    return evaluate(root, resolveRef(root, schema.$ref), value, path);
  }
  const issues: SchemaIssue[] = [];
  const fail = (keyword: string, message: string) => issues.push({ path, keyword, message });

  if (typeof schema.type === 'string' && !matchesType(value, schema.type)) {
    fail(
      'type',
      `must be ${schema.type}, got ${typeof value === 'function' ? 'a function' : typeOf(value)}`
    );
    return issues; // nothing below is meaningful for the wrong type
  }
  if ('const' in schema && value !== schema.const) {
    fail('const', `must be ${JSON.stringify(schema.const)}, got ${describeValue(value)}`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    fail(
      'enum',
      `must be one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')}; got ${describeValue(value)}`
    );
  }
  if (Array.isArray(schema.anyOf)) {
    const branches = schema.anyOf as SchemaNode[];
    const results = branches.map(branch => evaluate(root, branch, value, path));
    if (!results.some(result => result.length === 0)) {
      issues.push(...results[closestBranch(root, branches, value, results, path)]);
    }
  }
  if (typeof value === 'string') {
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
      fail(
        'minLength',
        schema.minLength === 1
          ? 'must not be empty'
          : `must have at least ${schema.minLength} characters`
      );
    }
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(value)) {
      fail('pattern', `must match ${schema.pattern}; got ${describeValue(value)}`);
    }
  }
  if (typeof value === 'number' && typeof schema.minimum === 'number' && value < schema.minimum) {
    fail('minimum', `must be at least ${schema.minimum}`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      fail(
        'minItems',
        `must have at least ${schema.minItems} item${schema.minItems === 1 ? '' : 's'}`
      );
    }
    if (schema.items) {
      value.forEach((item, index) =>
        issues.push(...evaluate(root, schema.items as SchemaNode, item, `${path}/${index}`))
      );
    }
  }
  if (isPlainObject(value)) {
    const properties = (schema.properties || {}) as Record<string, SchemaNode>;
    for (const key of (schema.required as string[]) || []) {
      if (!(key in value) || value[key] === undefined) {
        fail('required', `is missing required property '${key}'`);
      }
    }
    const keys = Object.keys(value).filter(key => value[key] !== undefined);
    if (typeof schema.maxProperties === 'number' && keys.length > schema.maxProperties) {
      fail(
        'maxProperties',
        schema.maxProperties === 0
          ? 'must be empty'
          : `must have at most ${schema.maxProperties} properties`
      );
    }
    for (const key of keys) {
      if (key in properties) {
        issues.push(
          ...evaluate(root, properties[key], value[key], `${path}/${escapePointer(key)}`)
        );
      } else if (schema.additionalProperties === false) {
        const known = Object.keys(properties);
        const lower = key.toLowerCase();
        const hint = known.find(
          k => k.toLowerCase() === lower || k.toLowerCase().startsWith(lower)
        );
        fail(
          'additionalProperties',
          `has unknown property '${key}'${hint ? ` (did you mean '${hint}'?)` : ''}`
        );
      }
    }
  }
  return issues;
}

export const evaluateSchema = (schema: SchemaNode, value: unknown): SchemaIssue[] =>
  evaluate(schema, schema, value, '');
