/**
 * Turns a catalog document (catalog.json) into text for a model's prompt. The document's JSON
 * Schema is exact but several times longer than a model needs; this keeps each property's name,
 * type, whether it is required and its description. It depends on nothing, so a client can build
 * the text without loading the renderer.
 */
type Schema = {
  type?: string;
  const?: unknown;
  enum?: unknown[];
  $ref?: string;
  anyOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  description?: string;
  minimum?: number;
  maximum?: number;
};

export type CatalogDocument = {
  catalogId: string;
  instructions?: string;
  components: Record<string, Schema>;
  functions?: Record<string, Schema & { returnType?: string }>;
};

const REF_NAMES: Record<string, string> = {
  DataBinding: 'binding',
  FunctionCall: 'call',
  DynamicString: 'string | binding | call',
  DynamicNumber: 'number | binding | call',
  DynamicBoolean: 'boolean | binding | call',
  DynamicStringList: 'string[] | binding | call',
  DynamicValue: 'any | binding | call',
  ChildList: 'id[] | {componentId, path}',
  ComponentId: 'id',
  Action: 'action',
  CheckRule: '{condition, message}',
};

function typeOf(schema: Schema | undefined): string {
  if (!schema) return 'any';
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop() ?? '';
    return REF_NAMES[name] ?? name;
  }
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map(v => JSON.stringify(v)).join(' | ');
  if (schema.anyOf) return [...new Set(schema.anyOf.map(typeOf))].join(' | ');
  if (schema.type === 'array') return `${wrap(typeOf(schema.items))}[]`;
  if (schema.type === 'object' && schema.properties) {
    const required = new Set(schema.required ?? []);
    const fields = Object.entries(schema.properties).map(
      ([name, value]) => `${name}${required.has(name) ? '' : '?'}: ${typeOf(value)}`
    );
    return `{${fields.join(', ')}}`;
  }
  return schema.type ?? 'any';
}

const wrap = (type: string) => (type.includes(' | ') ? `(${type})` : type);

/** Descriptions the shared A2UI types carry, which say nothing the type does not. */
const BOILERPLATE = /^(Represents a |A boolean value that can be|A list of |A template for)/;

/** Properties every component has and the prompt explains once. */
const SKIPPED = new Set(['component', 'id', 'accessibility', '@accessibility', 'weight', '@catalogId', '@extensions']);

const SYNTAX = `## Message syntax
- A component is {"id": "...", "component": "<Name>", ...properties}. Components are a flat list; containers name their children by id. Exactly one component has the id "root".
- binding: {"@path": "/a/b"} reads the data model at that JSON Pointer; on an input's value it also writes the user's edits there. A path with no leading slash is relative to the row inside a list template.
- call: {"@call": "<function>", "args": {...}} computes a value in the browser. Arguments may be bindings or calls.
- action: {"event": {"name": "...", "context": {...}}} is sent to you when the user presses the Button.
- "@checks": [{"condition": <boolean binding or call>, "message": "..."}] validates an input.`;

export function catalogPrompt(doc: CatalogDocument): string {
  const components = Object.entries(doc.components).map(([name, schema]) => {
    const required = new Set(schema.required ?? []);
    const lines = Object.entries(schema.properties ?? {})
      .filter(([prop]) => !SKIPPED.has(prop))
      .map(([prop, value]) => {
        const described = prop !== '@checks' && value.description && !BOILERPLATE.test(value.description);
        return `- ${prop}${required.has(prop) ? ' (required)' : ''}: ${typeOf(value)}.${described ? ` ${value.description}` : ''}`;
      });
    return `### ${name}\n${lines.join('\n')}`;
  });

  const functions = Object.entries(doc.functions ?? {}).map(([name, schema]) => {
    const args = Object.keys(schema.properties?.args?.properties ?? {}).join(', ');
    return `- ${name}(${args})${schema.returnType ? ` -> ${schema.returnType}` : ''}${schema.description ? `: ${schema.description}` : ''}`;
  });

  return [
    `Catalog id: ${doc.catalogId}`,
    doc.instructions ?? '',
    SYNTAX,
    `## Components\n${components.join('\n\n')}`,
    functions.length ? `## Functions\n${functions.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}
