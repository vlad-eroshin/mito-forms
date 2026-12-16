import { readFieldValue, writeFieldValue, type InputField, type InputOption } from '@mito-forms/core';
import type { Spec } from '../spec/spec';
import type { Control } from './controls';
import { baselineGroups, ELEMENTS, elementTitle, type Element } from './panelBaseline';

/**
 * A control the agent described for its editor: plain data, kept per dataset. It names a place in the
 * spec and the input to edit it with, and nothing else. The app turns it into a mito-forms field
 * with a `dataPath`, so it reads and writes the spec exactly as the built-in declared controls do.
 */
export type ExtraControl = {
  label: string;
  /** Dotted spec path, such as `encoding.size.scale.rangeMax`. */
  path: string;
  type: 'slider' | 'number' | 'switch' | 'select' | 'text';
  min?: number;
  max?: number;
  step?: number;
  options?: { label: string; value: string | number | boolean }[];
};

export const EXTRA_FIELDSET = 'agent';

const PATH = /^(mark|encoding|config)(\.[A-Za-z][A-Za-z0-9]*){1,5}$/;
const TYPES = ['slider', 'number', 'switch', 'select', 'text'];
/** What a chart is made of. These stay with the built-in controls, which know what else must change with them. */
const STRUCTURAL = /^(mark\.type|encoding\.[A-Za-z]+\.(field|type|aggregate|bin|timeUnit))$/;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isScalar = (value: unknown) => ['string', 'number', 'boolean'].includes(typeof value);

/** Check one control the model proposed. Returns the control, cleaned, or why it cannot be shown. */
export function checkExtraControl(candidate: unknown, builtInPaths: string[]): ExtraControl | string {
  const c = (candidate ?? {}) as Record<string, unknown>;
  const label = typeof c.label === 'string' ? c.label.trim() : '';
  const name = label || String(c.path ?? 'a control');
  if (!label || label.length > 40) return `${name}: needs a label of at most 40 characters.`;
  if (typeof c.path !== 'string' || !PATH.test(c.path)) {
    return `${name}: the path must be a dotted path under mark, encoding or config.`;
  }
  if (STRUCTURAL.test(c.path) || builtInPaths.includes(c.path)) {
    return `${name}: ${c.path} belongs to one of the full editor's controls; refer to that control with "use".`;
  }
  if (typeof c.type !== 'string' || !TYPES.includes(c.type)) return `${name}: the type must be one of ${TYPES.join(', ')}.`;
  const control: ExtraControl = { label, path: c.path, type: c.type as ExtraControl['type'] };
  if (control.type === 'slider') {
    if (!isNumber(c.min) || !isNumber(c.max) || c.min >= c.max) return `${name}: a slider needs min below max.`;
    if (c.step !== undefined && (!isNumber(c.step) || c.step <= 0)) return `${name}: step must be a positive number.`;
  }
  if (control.type === 'slider' || control.type === 'number') {
    if (isNumber(c.min)) control.min = c.min;
    if (isNumber(c.max)) control.max = c.max;
    if (isNumber(c.step) && c.step > 0) control.step = c.step;
  }
  if (control.type === 'select') {
    const options = Array.isArray(c.options) ? c.options : [];
    const clean = options.flatMap(o =>
      o && typeof o.label === 'string' && isScalar(o.value) ? [{ label: o.label, value: o.value as string }] : []
    );
    if (clean.length < 2 || clean.length !== options.length || clean.length > 20) {
      return `${name}: a select needs 2 to 20 options, each with a label and a value.`;
    }
    control.options = clean;
  }
  return control;
}

/**
 * One row of the contextual editor. The model either names a control the app already has (`use`: one of
 * the full editor's, or one from the option library, which brings its logic and conditions with
 * it) or describes a new one over a spec path.
 */
export type PanelRow = { use: string } | ExtraControl;
/** A section of the contextual editor: the options for one element of the chart. */
export type PanelGroup = {
  element: Element;
  /** Only for `other`, which has no name of its own. */
  title?: string;
  /** False when the section should start folded. */
  open?: boolean;
  rows: PanelRow[];
};
/** A chart worth looking at next: a short label and the request that makes it. */
export type Suggestion = { label: string; prompt: string };
/** Everything the contextual editor shows, kept per dataset. */
export type AgentEditorState = {
  groups: PanelGroup[];
  suggestions: Suggestion[];
  /** True when the app built the groups by rule because the model had not spoken for this chart. */
  byApp?: boolean;
};
export const EMPTY_AGENT_EDITOR: AgentEditorState = { groups: [], suggestions: [] };

export const MAX_GROUPS = 8;
export const MAX_ROWS_PER_GROUP = 20;

export const isUse = (row: PanelRow): row is { use: string } => 'use' in row;
export const rowName = (row: PanelRow) => (isUse(row) ? row.use : extraControlName(row.path));
/** Stable id of a group: its element, or its title for the groups the model named itself. */
export const groupKey = (group: PanelGroup) => (group.element === 'other' ? `other:${group.title ?? ''}` : group.element);
export const groupTitle = (group: PanelGroup, spec: Spec) =>
  group.element === 'other' && group.title ? group.title : elementTitle(group.element, spec);

/**
 * Check the editor a turn proposed. The model sends the whole editor each time, so the result
 * replaces what was there. Anything that fails a check is left out and named.
 *
 * `catalog` is every control that can be used by name: the full editor's and the library's.
 */
export function resolvePanel(
  proposed: unknown,
  catalog: Control[],
  spec: Spec
): { groups: PanelGroup[]; rejected: string[] } {
  const groups: PanelGroup[] = [];
  const rejected: string[] = [];
  const taken = new Set<string>();
  const list = Array.isArray(proposed) ? proposed : [];
  // A flat list of rows, with no groups, is read as one group.
  const flat = list.length > 0 && list.every(item => item && !Array.isArray((item as { rows?: unknown }).rows));
  const sections = flat ? [{ element: 'other', title: 'For this chart', rows: list }] : list;

  for (const candidate of sections) {
    const g = (candidate ?? {}) as Record<string, unknown>;
    const element = (ELEMENTS as readonly string[]).includes(String(g.element)) ? (g.element as Element) : 'other';
    const title = typeof g.title === 'string' && g.title.trim() ? g.title.trim().slice(0, 30) : undefined;
    const key = groupKey({ element, title, rows: [] });
    let group = groups.find(existing => groupKey(existing) === key);
    if (!group) {
      if (groups.length >= MAX_GROUPS) {
        rejected.push(`${title ?? element}: the contextual editor holds at most ${MAX_GROUPS} sections.`);
        continue;
      }
      group = { element, ...(title && element === 'other' ? { title } : {}), ...(g.open === false ? { open: false } : {}), rows: [] };
      groups.push(group);
    }
    const add = (row: PanelRow, label: string) => {
      // A control appears once: the first section that lists it keeps it.
      if (taken.has(rowName(row))) return;
      if (group.rows.length >= MAX_ROWS_PER_GROUP) {
        rejected.push(`${label}: a section holds at most ${MAX_ROWS_PER_GROUP} controls.`);
        return;
      }
      taken.add(rowName(row));
      group.rows.push(row);
    };
    for (const item of Array.isArray(g.rows) ? g.rows : []) {
      const c = (item ?? {}) as Record<string, unknown>;
      const name = typeof item === 'string' ? item : c.use;
      if (typeof name === 'string') {
        if (catalog.some(b => b.name === name)) add({ use: name }, name);
        else rejected.push(`${name}: there is no control by that name.`);
        continue;
      }
      // A described control over a path an existing control handles becomes that control.
      const same = catalog.find(b => b.path(spec) === c.path);
      if (same) {
        add({ use: same.name }, same.name);
        continue;
      }
      const checked = checkExtraControl(item, []);
      if (typeof checked === 'string') rejected.push(checked);
      else add(checked, checked.label);
    }
  }
  return { groups: groups.filter(group => group.rows.length > 0), rejected };
}

/** The editor the app builds by rule for this chart. See `baselineGroups`. */
export function baselinePanel(spec: Spec, catalog: Control[]): PanelGroup[] {
  return baselineGroups(spec)
    .map(({ element, rows }, index) => ({
      element,
      // The first sections are what a person reaches for; the rest wait folded.
      ...(index > 2 ? { open: false } : {}),
      rows: rows.filter(name => catalog.some(c => c.name === name)).map(name => ({ use: name })),
    }))
    .filter(group => group.rows.length > 0);
}

/**
 * Bring an editor up to date with a chart it was not built for, without taking anything away:
 * sections the chart now calls for are added, and existing sections gain the rows the rule would
 * give them. What the model chose, described or ordered stays as it is.
 */
export function extendPanel(groups: PanelGroup[], spec: Spec, catalog: Control[]): { groups: PanelGroup[]; changed: boolean } {
  const taken = new Set(groups.flatMap(group => group.rows.map(rowName)));
  let changed = false;
  const next = groups.map(group => ({ ...group, rows: [...group.rows] }));
  for (const baseline of baselinePanel(spec, catalog)) {
    const missing = baseline.rows.filter(row => !taken.has(rowName(row)));
    if (missing.length === 0) continue;
    missing.forEach(row => taken.add(rowName(row)));
    changed = true;
    const existing = next.find(group => group.element === baseline.element);
    if (existing) {
      // Each new row goes where the rule puts it: after the nearest row before it that is already there.
      for (const row of missing) {
        const order = baseline.rows.map(rowName);
        const before = order.slice(0, order.indexOf(rowName(row))).reverse();
        const anchor = before.map(name => existing.rows.findIndex(r => rowName(r) === name)).find(i => i >= 0);
        existing.rows.splice(anchor === undefined ? existing.rows.length : anchor + 1, 0, row);
      }
    }
    else {
      // A new section takes its usual place among the elements, so it lands before any section
      // that comes later in a chart's order, the model's own "other" sections included.
      const rank = (element: string) => ELEMENTS.indexOf(element as Element);
      const at = next.findIndex(group => rank(group.element) > rank(baseline.element));
      next.splice(at < 0 ? next.length : at, 0, { element: baseline.element, rows: missing });
    }
  }
  return { groups: changed ? next : groups, changed };
}

/** Up to three suggestions, each with a label and a request. Anything else is dropped. */
export function checkSuggestions(proposed: unknown): Suggestion[] {
  return (Array.isArray(proposed) ? proposed : [])
    .flatMap(s =>
      s && typeof s.label === 'string' && typeof s.prompt === 'string' && s.label.trim() && s.prompt.trim()
        ? [{ label: s.label.trim().slice(0, 60), prompt: s.prompt.trim().slice(0, 300) }]
        : []
    )
    .slice(0, 3);
}

/** Fieldset name of the contextual editor's n-th section. */
export const groupFieldset = (index: number) => `group${index}`;

/** The contextual editor's rows as controls, each in its section's fieldset, in the order given. */
export function buildPanelControls(groups: PanelGroup[], catalog: Control[]): Control[] {
  return groups.flatMap((group, index) =>
    group.rows.flatMap(row => {
      const control = isUse(row) ? catalog.find(c => c.name === row.use) : buildExtraControls([row])[0];
      return control ? [{ ...control, fieldset: groupFieldset(index) }] : [];
    })
  );
}

/** The label a row is shown with. */
export const rowLabel = (row: PanelRow, catalog: Control[]) =>
  isUse(row) ? String(catalog.find(c => c.name === row.use)?.field.label ?? row.use) : row.label;

export const extraControlName = (path: string) => `extra:${path}`;

/**
 * When an added control applies. One under `encoding.<channel>` shows while that channel is in
 * use; the rest always show. The condition comes from the path, never from the model.
 */
function renderFor(path: string): string | undefined {
  const channel = /^encoding\.([A-Za-z]+)\./.exec(path)?.[1];
  return channel ? `_CONTEXT.encoding.${channel}.field || _CONTEXT.encoding.${channel}.aggregate` : undefined;
}

/** The added controls as panel controls: declared fields, each with its `dataPath` in the spec. */
export function buildExtraControls(extras: ExtraControl[]): Control[] {
  return extras.map(extra => {
    const name = extraControlName(extra.path);
    const field: Control['field'] = {
      type: extra.type,
      label: extra.label,
      dataPath: extra.path,
      ...(extra.min !== undefined ? { minValue: extra.min } : {}),
      ...(extra.max !== undefined ? { maxValue: extra.max } : {}),
      ...(extra.step !== undefined ? { step: extra.step } : {}),
      ...(extra.options ? { options: extra.options as InputOption[] } : {}),
      // A slider needs somewhere to stand while the spec holds no value yet.
      ...(extra.type === 'slider' ? { default: extra.min } : {}),
    };
    const full: InputField = { ...field, name };
    return {
      name,
      fieldset: EXTRA_FIELDSET,
      declared: true,
      field,
      render: renderFor(extra.path),
      path: () => extra.path,
      read: (spec: Spec) => readFieldValue(full, spec) ?? null,
      write: (spec: Spec, value) => writeFieldValue(full, spec, value),
    };
  });
}

/** What a turn did to the contextual editor: the line the agent says about it, and what to animate in. */
export type EditorChange = {
  /** One or two sentences in the agent's voice. Empty when nothing was added or removed. */
  note: string;
  /** Keys (see groupKey) of the sections that were not there before, in order. */
  sections: string[];
  /** Names of rows that are new in a section that was already there. */
  rows: string[];
  /** Keys of the sections that were there and gained rows. */
  grown: string[];
};

const listed = (items: string[], most = 3) =>
  items.length <= most
    ? items.length < 2
      ? items.join('')
      : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
    : `${items.slice(0, most).join(', ')} and ${items.length - most} more`;

/** Compares the editor before and after a turn and words the difference the way the agent would say it. */
export function describeEditorChange(before: PanelGroup[], after: PanelGroup[], catalog: Control[], spec: Spec): EditorChange {
  const name = (group: PanelGroup) => groupTitle(group, spec).split(' · ')[0];
  const labels = (rows: PanelRow[]) => rows.map(row => rowLabel(row, catalog));
  const had = new Map(before.map(group => [groupKey(group), new Set(group.rows.map(rowName))] as const));
  const fresh = after.filter(group => !had.has(groupKey(group)));
  const grown = after
    .filter(group => had.has(groupKey(group)))
    .map(group => ({ group, rows: group.rows.filter(row => !had.get(groupKey(group))!.has(rowName(row))) }))
    .filter(entry => entry.rows.length > 0);
  const kept = new Set(after.map(groupKey));
  const gone = before.filter(group => !kept.has(groupKey(group)));

  const sentences: string[] = [];
  if (fresh.length > 2) sentences.push(`I added ${listed(fresh.map(name), 4)} sections to the chart editor.`);
  else if (fresh.length > 0)
    sentences.push(
      `I added ${fresh.map(group => `a ${name(group)} section with ${listed(labels(group.rows))}`).join(', and ')} to the chart editor.`
    );
  if (grown.length === 1)
    sentences.push(`I ${fresh.length ? 'also ' : ''}added ${listed(labels(grown[0].rows))} to the ${name(grown[0].group)} section.`);
  else if (grown.length > 1)
    sentences.push(`I ${fresh.length ? 'also ' : ''}added options to the ${listed(grown.map(entry => name(entry.group)))} sections.`);
  if (gone.length > 0 && fresh.length > 0)
    sentences.push(`The ${listed(gone.map(name))} ${gone.length === 1 ? 'section is' : 'sections are'} gone, since this chart has no use for ${gone.length === 1 ? 'it' : 'them'}.`);
  return {
    note: sentences.join(' '),
    sections: fresh.map(groupKey),
    rows: grown.flatMap(entry => entry.rows.map(rowName)),
    grown: grown.map(entry => groupKey(entry.group)),
  };
}
