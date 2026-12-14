import type { ColumnFacts, Filter, FilterPanelState } from './filters';

/** Who last set a filter: the agent, or the person (by adding it or by changing its values). */
export type FilterOrigin = 'model' | 'user';

/** The mark a filter set by the agent carries, the same words the chart controls use. */
export const MODEL_MARK = 'set by model';

type Component = Record<string, unknown> & { id: string };
type Message = Record<string, any>;

const SURFACE_ID = 'filters';

/** Every component the messages define, by id; a later definition replaces an earlier one. */
function componentsOf(messages: unknown[]): Map<string, Component> {
  const byId = new Map<string, Component>();
  for (const message of messages as Message[]) {
    for (const component of message?.updateComponents?.components ?? []) {
      if (typeof component?.id === 'string') byId.set(component.id, component);
    }
  }
  return byId;
}

/** A filter on this column that keeps everything, or null when the column cannot be filtered. */
export function wideOpenFilter(column: string, facts: ColumnFacts): Filter | null {
  const values = facts.categories[column];
  if (values) return { column, kind: 'oneOf', values: [...values], on: true };
  const found = facts.schema.find(c => c.name === column);
  if (found?.type === 'quantitative' && found.min !== undefined && found.max !== undefined && found.min < found.max) {
    return { column, kind: 'range', min: found.min, max: found.max, on: true };
  }
  if (found?.type === 'temporal' && found.firstDay && found.lastDay && found.firstDay < found.lastDay) {
    return { column, kind: 'dateRange', min: found.firstDay, max: found.lastDay, on: true };
  }
  return null;
}

/** The columns the person can still add a filter for. */
export function addableColumns(facts: ColumnFacts, taken: string[]): string[] {
  return facts.schema.map(c => c.name).filter(name => !taken.includes(name) && wideOpenFilter(name, facts) !== null);
}

/** The two components of one filter, as the agent is asked to write them. */
function filterComponents(filter: Filter, index: number, facts: ColumnFacts): Component[] {
  const set = `userSet${index}`;
  const input = `userInput${index}`;
  const column = facts.schema.find(c => c.name === filter.column);
  return [
    { id: set, component: 'FieldSet', title: filter.column, children: [input] },
    filter.kind === 'dateRange'
      ? {
          id: input,
          component: 'DateRangeField',
          min: column?.firstDay ?? filter.min,
          max: column?.lastDay ?? filter.max,
          low: { '@path': `/filters/${index}/min` },
          high: { '@path': `/filters/${index}/max` },
          histogram: { '@path': `/histograms/${index}` },
        }
      : filter.kind === 'range'
      ? {
          id: input,
          component: 'RangeField',
          min: column?.min ?? filter.min,
          max: column?.max ?? filter.max,
          low: { '@path': `/filters/${index}/min` },
          high: { '@path': `/filters/${index}/max` },
          histogram: { '@path': `/histograms/${index}` },
        }
      : {
          id: input,
          component: 'MultiSelect',
          value: { '@path': `/filters/${index}/values` },
          options: (facts.categories[filter.column] ?? filter.values).map(v => ({ label: v, value: v })),
        },
  ];
}

/** A whole panel written by the app, for filters whose own messages cannot be carried on. */
function wholePanel(filters: Filter[], origins: FilterOrigin[], facts: ColumnFacts, catalogId: string, version: string): FilterPanelState {
  const all = filters.map((f, i) => filterComponents(f, i, facts));
  return {
    messages: [
      { version, createSurface: { surfaceId: SURFACE_ID, catalogId } },
      { version, updateDataModel: { surfaceId: SURFACE_ID, path: '/', value: { filters } } },
      {
        version,
        updateComponents: {
          surfaceId: SURFACE_ID,
          components: [
            { id: 'root', component: 'Form', layout: 'strip', children: all.map(([set]) => set.id) },
            ...all.flat(),
          ],
        },
      },
    ],
    model: { filters },
    origins,
  };
}

const versionOf = (panel: FilterPanelState | null) => (panel?.messages[0] as Message | undefined)?.version ?? '1.0';

/**
 * The panel with one more filter, added by the person. The agent's messages are kept as they are;
 * one more message adds the new filter's components and puts it at the end of the strip. With no
 * panel yet, or one whose root is not a plain list of children, a whole panel is written here.
 */
export function addFilter(
  panel: FilterPanelState | null,
  filter: Filter,
  facts: ColumnFacts,
  catalogId: string
): FilterPanelState {
  const filters = [...(panel?.model.filters ?? []), filter];
  const origins: FilterOrigin[] = [...filters.slice(0, -1).map((_, i) => panel?.origins?.[i] ?? 'model'), 'user'];
  const index = filters.length - 1;
  const root = panel ? componentsOf(panel.messages).get('root') : undefined;
  const version = versionOf(panel);
  if (panel && root && Array.isArray(root.children)) {
    // Ids already in use (a filter was removed since) must not be reused for different components.
    const taken = componentsOf(panel.messages);
    let n = index;
    while (taken.has(`userSet${n}`) || taken.has(`userInput${n}`)) n++;
    const added = filterComponents(filter, index, facts).map(c => ({
      ...c,
      id: c.id.replace(/\d+$/, String(n)),
      ...(Array.isArray(c.children) ? { children: [`userInput${n}`] } : {}),
    }));
    const message = {
      version,
      updateComponents: {
        surfaceId: SURFACE_ID,
        components: [{ ...root, children: [...root.children, added[0].id] }, ...added],
      },
    };
    return { messages: [...panel.messages, message], model: { filters }, origins };
  }
  return wholePanel(filters, origins, facts, catalogId, version);
}

/** The FieldSet that holds the inputs of the filter at `index`, found by what its inputs are bound to. */
function setOfFilter(byId: Map<string, Component>, index: number): Component | undefined {
  for (const component of byId.values()) {
    if (component.component !== 'FieldSet' || !Array.isArray(component.children)) continue;
    const inside = component.children.map(id => JSON.stringify(byId.get(id as string) ?? null)).join();
    if (inside.includes(`"/filters/${index}/`)) return component;
  }
  return undefined;
}

const INDEXED_PATH = /^\/(filters|histograms|marks)\/(\d+)(\/.*)?$/;

/**
 * The panel without the filter at `index`; null when it was the last one. The agent's messages are
 * kept: the filter's FieldSet and inputs are taken out, and every binding to a later filter moves
 * down one. A panel laid out some other way is written afresh by the app.
 */
export function removeFilter(
  panel: FilterPanelState,
  index: number,
  facts: ColumnFacts,
  catalogId: string
): FilterPanelState | null {
  const filters = panel.model.filters.filter((_, i) => i !== index);
  if (filters.length === 0) return null;
  const origins = panel.model.filters.map((_, i) => panel.origins?.[i] ?? 'model').filter((_, i) => i !== index);
  const set = setOfFilter(componentsOf(panel.messages), index);
  if (!set) return wholePanel(filters, origins, facts, catalogId, versionOf(panel));

  const gone = new Set<string>([set.id, ...(set.children as string[])]);
  const shift = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const m = INDEXED_PATH.exec(value);
      return m && Number(m[2]) > index ? `/${m[1]}/${Number(m[2]) - 1}${m[3] ?? ''}` : value;
    }
    if (Array.isArray(value)) return value.map(shift);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shift(inner)]));
    }
    return value;
  };
  const messages = (structuredClone(panel.messages) as Message[])
    .map(message => {
      const update = message.updateComponents;
      if (update?.components) {
        update.components = (update.components as Component[])
          .filter(component => !gone.has(component.id))
          .map(component => ({
            ...(shift(component) as Component),
            ...(Array.isArray(component.children)
              ? { children: component.children.filter(id => !gone.has(id as string)) }
              : {}),
          }));
      }
      const data = message.updateDataModel;
      if (data?.path === '/' && Array.isArray(data.value?.filters)) {
        data.value = { ...data.value, filters: data.value.filters.filter((_: unknown, i: number) => i !== index) };
      }
      return message;
    })
    // A message left with nothing to say (it only added the removed filter) is dropped.
    .filter(message => !message.updateComponents || message.updateComponents.components.length > 0);
  return { messages, model: { filters }, origins };
}

/** The name of the action a filter's × sends, with the filter's position as `index`. */
export const REMOVE_ACTION = 'removeFilter';

/**
 * The same messages with each filter's FieldSet given a badge bound to /marks/<i>, where the app
 * says who set that filter, and a × that asks the app to remove it. A FieldSet belongs to the filter its inputs are bound to.
 */
export function withMarks(messages: unknown[]): unknown[] {
  const copy = structuredClone(messages) as Message[];
  const byId = componentsOf(copy);
  for (const component of byId.values()) {
    if (component.component !== 'FieldSet' || !Array.isArray(component.children)) continue;
    const inside = component.children.map(id => JSON.stringify(byId.get(id as string) ?? null)).join();
    const index = /"\/filters\/(\d+)\//.exec(inside)?.[1];
    if (index === undefined) continue;
    component.badge = { '@path': `/marks/${index}` };
    component.dismiss = { event: { name: REMOVE_ACTION, context: { index: Number(index) } } };
  }
  return copy;
}

/** Who set each filter after the person's edit: a filter whose values changed is now theirs. */
export function originsAfterEdit(panel: FilterPanelState, next: Filter[]): FilterOrigin[] {
  return next.map((filter, i) =>
    JSON.stringify(filter) === JSON.stringify(panel.model.filters[i]) ? (panel.origins?.[i] ?? 'model') : 'user'
  );
}

/** Who set each filter of a panel the agent just sent: its own, except those it kept exactly as the person had them. */
export function originsAfterAgent(previous: FilterPanelState | null, next: Filter[]): FilterOrigin[] {
  return next.map(filter => {
    const before = previous?.model.filters.findIndex(f => f.column === filter.column) ?? -1;
    const kept = before >= 0 && previous!.origins?.[before] === 'user';
    return kept && JSON.stringify(previous!.model.filters[before]) === JSON.stringify(filter) ? 'user' : 'model';
  });
}
